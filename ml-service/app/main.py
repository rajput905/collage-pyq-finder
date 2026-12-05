"""
FastAPI topic-tagging service.

  GET  /health   model status per subject
  POST /tag      predict the topic of one or more questions
  POST /train    retrain one subject's model with extra labelled questions

This service never talks to MongoDB: the Node server sends it question text
and stores the answer. That keeps database credentials only in the Node server.
"""
from __future__ import annotations

import logging
import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field, model_validator

from .tagger import TopicTagger, file_hash, load_training_csv

BASE_DIR = Path(__file__).resolve().parent.parent


def _load_dotenv() -> None:
    """Tiny .env reader so the service needs no extra dependency."""
    env_file = BASE_DIR / ".env"
    if not env_file.exists():
        return
    for line in env_file.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            key, value = line.split("=", 1)
            os.environ.setdefault(key.strip(), value.strip())


_load_dotenv()
MODEL_PATH = BASE_DIR / os.getenv("MODEL_PATH", "models/tagger.joblib")
TRAINING_DATA = BASE_DIR / os.getenv("TRAINING_DATA", "data/training_data.csv")
API_KEY = os.getenv("ML_API_KEY", "")

log = logging.getLogger("ml-service")
logging.basicConfig(level=logging.INFO, format="[ml] %(message)s")

tagger = TopicTagger()


def load_or_train() -> TopicTagger:
    """Use the saved model if it was built from the current training CSV, else retrain."""
    current_hash = file_hash(TRAINING_DATA) if TRAINING_DATA.exists() else None
    if MODEL_PATH.exists():
        try:
            saved = TopicTagger.load(MODEL_PATH)
            if saved.base_hash == current_hash and saved.models:
                log.info("loaded saved model: %s", saved.info())
                return saved
            log.info("training data changed since the model was saved, retraining")
        except Exception as exc:  # corrupted / incompatible file
            log.warning("could not load saved model (%s), retraining", exc)
    fresh = TopicTagger(base_hash=current_hash)
    if TRAINING_DATA.exists():
        fresh.train_from_dataframe(load_training_csv(TRAINING_DATA))
        fresh.save(MODEL_PATH)
        log.info("trained from %s: %s", TRAINING_DATA.name, fresh.info())
    else:
        log.warning("no training data at %s; /tag will return 404 until /train is called", TRAINING_DATA)
    return fresh


@asynccontextmanager
async def lifespan(_app: FastAPI):
    global tagger
    tagger = load_or_train()
    yield


app = FastAPI(
    title="PYQ Topic Tagger",
    description="Suggests the unit/topic of an exam question (TF-IDF + Logistic Regression).",
    version="1.0.0",
    lifespan=lifespan,
)


def check_api_key(x_api_key: str | None = Header(default=None)) -> None:
    if API_KEY and x_api_key != API_KEY:
        raise HTTPException(status_code=401, detail="invalid or missing X-API-Key")


# ---------- schemas ----------
class TagItem(BaseModel):
    text: str = Field(min_length=1, max_length=4000)
    candidates: list[str] | None = Field(default=None, description="Only choose among these topic names")


class TagRequest(BaseModel):
    subject: str = Field(min_length=1, max_length=20, description="Subject code, e.g. OS")
    text: str | None = Field(default=None, max_length=4000, description="A single question (or use items)")
    items: list[TagItem] | None = Field(default=None, max_length=1000)
    candidates: list[str] | None = Field(default=None, description="Topic names allowed for `text`")

    @model_validator(mode="after")
    def need_text_or_items(self):
        if not self.text and not self.items:
            raise ValueError("send either `text` or `items`")
        return self


class Prediction(BaseModel):
    topic: str | None
    confidence: float
    alternatives: list[dict]


class TagResponse(BaseModel):
    subject: str
    predictions: list[Prediction]


class TrainSample(BaseModel):
    text: str = Field(min_length=3, max_length=4000)
    topic: str = Field(min_length=1, max_length=120)


class TrainRequest(BaseModel):
    subject: str = Field(min_length=1, max_length=20)
    samples: list[TrainSample] = Field(min_length=1, max_length=20000)
    include_base: bool = Field(default=True, description="Also use this subject's rows from the bundled training CSV")


# ---------- routes ----------
@app.get("/")
def root():
    return {"service": "pyq-topic-tagger", "docs": "/docs", "health": "/health"}


@app.get("/health")
def health():
    return {"status": "ok", "subjects": tagger.info()}


@app.post("/tag", response_model=TagResponse, dependencies=[Depends(check_api_key)])
def tag(req: TagRequest):
    subject = req.subject.strip().upper()
    if not tagger.has_subject(subject):
        raise HTTPException(status_code=404, detail=f"no model for subject '{subject}'. Train it with POST /train")
    if req.items:
        texts = [i.text for i in req.items]
        candidates = [i.candidates for i in req.items]
    else:
        texts = [req.text]
        candidates = [req.candidates]
    preds = tagger.predict(subject, texts, candidates)
    return {"subject": subject, "predictions": preds}


@app.post("/train", dependencies=[Depends(check_api_key)])
def train(req: TrainRequest):
    subject = req.subject.strip().upper()
    texts = [s.text.strip() for s in req.samples]
    labels = [s.topic.strip() for s in req.samples]
    if req.include_base and TRAINING_DATA.exists():
        base = load_training_csv(TRAINING_DATA)
        base = base[base["subject"] == subject]
        texts += base["text"].tolist()
        labels += base["topic"].tolist()
    # drop exact duplicates (same text + topic)
    pairs = list(dict.fromkeys(zip(texts, labels)))
    texts, labels = [p[0] for p in pairs], [p[1] for p in pairs]
    try:
        model = tagger.train_subject(subject, texts, labels)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    tagger.save(MODEL_PATH)
    return {"subject": subject, "samples": model.samples, "topics": len(model.topics), "cv_accuracy": model.cv_accuracy}
