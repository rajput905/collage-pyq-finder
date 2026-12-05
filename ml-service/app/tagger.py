"""
Topic tagger: TF-IDF features + Logistic Regression, one model per subject.

TF-IDF turns each question into a vector of word weights (words that are
frequent in this question but rare overall get a high weight). Logistic
Regression then learns which words point to which topic from labelled
examples. predict() returns the best topic, its probability ("confidence")
and the runner-up topics.
"""
from __future__ import annotations

import hashlib
import threading
from dataclasses import dataclass, field
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedKFold, cross_val_score
from sklearn.pipeline import FeatureUnion, Pipeline


def build_pipeline() -> Pipeline:
    features = FeatureUnion(
        [
            # whole words and word pairs ("page replacement", "round robin")
            ("words", TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True, stop_words="english", min_df=1)),
            # character pieces, so "schedulers" still matches "scheduling"
            ("chars", TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), sublinear_tf=True, min_df=1)),
        ]
    )
    clf = LogisticRegression(max_iter=3000, C=10.0, class_weight="balanced")
    return Pipeline([("tfidf", features), ("clf", clf)])


def load_training_csv(path: str | Path) -> pd.DataFrame:
    """Loads and cleans a labelled CSV with columns subject,text,topic."""
    df = pd.read_csv(path, dtype=str, keep_default_na=False)
    df.columns = [c.strip().lower() for c in df.columns]
    missing = {"subject", "text", "topic"} - set(df.columns)
    if missing:
        raise ValueError(f"training CSV is missing columns: {sorted(missing)}")
    df = df[["subject", "text", "topic"]].copy()
    for col in df.columns:
        df[col] = df[col].astype(str).str.strip()
    df["subject"] = df["subject"].str.upper()
    df["text"] = df["text"].str.replace(r"\s+", " ", regex=True)
    df = df[(df["text"].str.len() >= 3) & (df["topic"] != "") & (df["subject"] != "")]
    return df.drop_duplicates(subset=["subject", "text", "topic"]).reset_index(drop=True)


def file_hash(path: str | Path) -> str:
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()[:16]


@dataclass
class SubjectModel:
    pipeline: Pipeline
    samples: int
    topics: list[str]
    cv_accuracy: float | None = None


@dataclass
class TopicTagger:
    models: dict[str, SubjectModel] = field(default_factory=dict)
    base_hash: str | None = None
    _lock: threading.Lock = field(default_factory=threading.Lock, repr=False)

    # ---------- training ----------
    @staticmethod
    def _cv_accuracy(texts: list[str], labels: list[str]) -> float | None:
        counts = pd.Series(labels).value_counts()
        folds = int(min(5, counts.min()))
        if folds < 2 or len(counts) < 2:
            return None
        cv = StratifiedKFold(n_splits=folds, shuffle=True, random_state=42)
        scores = cross_val_score(build_pipeline(), texts, labels, cv=cv)
        return round(float(scores.mean()), 3)

    def train_subject(self, subject: str, texts: list[str], labels: list[str], evaluate: bool = True) -> SubjectModel:
        subject = subject.strip().upper()
        if len(set(labels)) < 2:
            raise ValueError("need examples for at least 2 different topics")
        pipeline = build_pipeline()
        pipeline.fit(texts, labels)
        model = SubjectModel(
            pipeline=pipeline,
            samples=len(texts),
            topics=sorted(set(labels)),
            cv_accuracy=self._cv_accuracy(texts, labels) if evaluate else None,
        )
        with self._lock:
            self.models[subject] = model
        return model

    def train_from_dataframe(self, df: pd.DataFrame, evaluate: bool = True) -> dict[str, SubjectModel]:
        trained = {}
        for subject, group in df.groupby("subject"):
            trained[subject] = self.train_subject(subject, group["text"].tolist(), group["topic"].tolist(), evaluate)
        return trained

    # ---------- prediction ----------
    def has_subject(self, subject: str) -> bool:
        return subject.strip().upper() in self.models

    def predict(self, subject: str, texts: list[str], candidates: list[list[str] | None] | None = None, top_k: int = 3):
        """
        Returns one dict per text: {topic, confidence, alternatives}.
        `candidates[i]` (optional) limits text i to those topic names, e.g.
        the topics of the unit written in the CSV.
        """
        model = self.models[subject.strip().upper()]
        classes = list(model.pipeline.classes_)
        lower_index = {c.lower(): i for i, c in enumerate(classes)}
        probs = model.pipeline.predict_proba(texts)

        results = []
        for i, row in enumerate(probs):
            p = np.array(row, dtype=float)
            allowed = candidates[i] if candidates and i < len(candidates) else None
            if allowed:
                idx = [lower_index[c.strip().lower()] for c in allowed if c.strip().lower() in lower_index]
                if idx:
                    mask = np.zeros_like(p)
                    mask[idx] = 1.0
                    p = p * mask
                    total = p.sum()
                    p = p / total if total > 0 else mask / mask.sum()
                else:
                    # none of the candidate topics is known to the model
                    results.append({"topic": None, "confidence": 0.0, "alternatives": []})
                    continue
            order = np.argsort(-p)
            ranked = [{"topic": classes[j], "confidence": round(float(p[j]), 4)} for j in order[:top_k] if p[j] > 0]
            best = ranked[0] if ranked else {"topic": None, "confidence": 0.0}
            results.append({"topic": best["topic"], "confidence": best["confidence"], "alternatives": ranked[1:]})
        return results

    # ---------- info / persistence ----------
    def info(self) -> dict:
        return {
            code: {"samples": m.samples, "topics": len(m.topics), "cv_accuracy": m.cv_accuracy}
            for code, m in sorted(self.models.items())
        }

    def save(self, path: str | Path) -> None:
        path = Path(path)
        path.parent.mkdir(parents=True, exist_ok=True)
        joblib.dump({"models": self.models, "base_hash": self.base_hash}, path)

    @classmethod
    def load(cls, path: str | Path) -> "TopicTagger":
        data = joblib.load(path)
        return cls(models=data["models"], base_hash=data.get("base_hash"))
