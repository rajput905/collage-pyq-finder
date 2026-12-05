from pathlib import Path

import pytest

from app.tagger import TopicTagger, load_training_csv

DATA = Path(__file__).resolve().parent.parent / "data" / "training_data.csv"


@pytest.fixture(scope="module")
def tagger():
    t = TopicTagger()
    t.train_from_dataframe(load_training_csv(DATA), evaluate=False)
    return t


def test_training_data_loads():
    df = load_training_csv(DATA)
    assert len(df) > 100
    assert set(df.columns) == {"subject", "text", "topic"}
    assert df["topic"].nunique() >= 5


@pytest.mark.parametrize(
    "text,expected",
    [
        ("Use Banker's algorithm to find the safe sequence for the given matrices", "Deadlock Avoidance & Detection"),
        ("Find the number of page faults using LRU for the reference string with 4 frames", "Virtual Memory & Page Replacement"),
        ("Draw the Gantt chart for round robin scheduling and find the average waiting time", "CPU Scheduling"),
        ("Calculate total head movement using SSTF for the disk request queue", "Disk Scheduling"),
        ("Solve the dining philosophers problem using semaphores", "Process Synchronization"),
    ],
)
def test_predicts_obvious_topics(tagger, text, expected):
    pred = tagger.predict("OS", [text])[0]
    assert pred["topic"] == expected
    assert 0 < pred["confidence"] <= 1


def test_candidates_restrict_prediction(tagger):
    allowed = ["File Systems", "Disk Scheduling"]
    pred = tagger.predict("OS", ["Explain Banker's algorithm"], [allowed])[0]
    assert pred["topic"] in allowed
    assert all(a["topic"] in allowed for a in pred["alternatives"])


def test_unknown_candidates_give_no_topic(tagger):
    pred = tagger.predict("OS", ["Explain paging"], [["Not A Topic"]])[0]
    assert pred["topic"] is None


def test_subject_lookup_is_case_insensitive(tagger):
    assert tagger.has_subject("os")
    assert not tagger.has_subject("DBMS")
