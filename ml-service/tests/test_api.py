import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:  # runs the startup (loads / trains the model)
        yield c


def test_health(client):
    r = client.get("/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert "OS" in body["subjects"]


def test_tag_single_text(client):
    r = client.post("/tag", json={"subject": "os", "text": "Explain the SCAN and C-SCAN disk scheduling algorithms"})
    assert r.status_code == 200
    pred = r.json()["predictions"][0]
    assert pred["topic"] == "Disk Scheduling"


def test_tag_batch_with_candidates(client):
    r = client.post(
        "/tag",
        json={
            "subject": "OS",
            "items": [
                {"text": "What is thrashing?"},
                {"text": "What is thrashing?", "candidates": ["CPU Scheduling", "Process Synchronization"]},
            ],
        },
    )
    assert r.status_code == 200
    preds = r.json()["predictions"]
    assert len(preds) == 2
    assert preds[0]["topic"] == "Virtual Memory & Page Replacement"
    assert preds[1]["topic"] in {"CPU Scheduling", "Process Synchronization"}


def test_tag_unknown_subject(client):
    r = client.post("/tag", json={"subject": "XYZ", "text": "anything at all"})
    assert r.status_code == 404


def test_tag_requires_text_or_items(client):
    r = client.post("/tag", json={"subject": "OS"})
    assert r.status_code == 422


def test_train_new_subject(client, tmp_path, monkeypatch):
    import app.main as main

    monkeypatch.setattr(main, "MODEL_PATH", tmp_path / "model.joblib")
    samples = [
        {"text": "Explain normalization and 3NF", "topic": "Normalization"},
        {"text": "What is BCNF? How is it different from 3NF?", "topic": "Normalization"},
        {"text": "Define functional dependency", "topic": "Normalization"},
        {"text": "Write an SQL query using GROUP BY and HAVING", "topic": "SQL"},
        {"text": "Explain joins in SQL with examples", "topic": "SQL"},
        {"text": "Write SQL to find the second highest salary", "topic": "SQL"},
    ]
    r = client.post("/train", json={"subject": "DBMS", "samples": samples, "include_base": False})
    assert r.status_code == 200, r.text
    assert r.json()["topics"] == 2
    r = client.post("/tag", json={"subject": "DBMS", "text": "Write an SQL query with an inner join"})
    assert r.json()["predictions"][0]["topic"] == "SQL"
