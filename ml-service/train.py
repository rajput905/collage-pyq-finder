"""
Train (or re-train) the topic tagger from the labelled CSV and report accuracy.

    python train.py                       # uses data/training_data.csv
    python train.py --data my_labels.csv  # columns: subject,text,topic
"""
import argparse
from pathlib import Path

from sklearn.metrics import classification_report
from sklearn.model_selection import train_test_split

from app.tagger import TopicTagger, build_pipeline, file_hash, load_training_csv

BASE_DIR = Path(__file__).resolve().parent


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--data", default=str(BASE_DIR / "data" / "training_data.csv"))
    parser.add_argument("--out", default=str(BASE_DIR / "models" / "tagger.joblib"))
    args = parser.parse_args()

    df = load_training_csv(args.data)
    print(f"Loaded {len(df)} labelled questions from {args.data}")

    for subject, group in df.groupby("subject"):
        print(f"\n=== {subject}: {len(group)} questions, {group['topic'].nunique()} topics ===")
        print(group["topic"].value_counts().to_string())
        # Hold out 25% to show how it does on questions it has not seen.
        if group["topic"].value_counts().min() >= 2:
            x_tr, x_te, y_tr, y_te = train_test_split(
                group["text"], group["topic"], test_size=0.25, random_state=42, stratify=group["topic"]
            )
            pipe = build_pipeline().fit(x_tr, y_tr)
            print("\nHeld-out report (25% test split):")
            print(classification_report(y_te, pipe.predict(x_te), zero_division=0))

    tagger = TopicTagger(base_hash=file_hash(args.data) if Path(args.data).resolve() == (BASE_DIR / "data" / "training_data.csv").resolve() else None)
    tagger.train_from_dataframe(df)
    tagger.save(args.out)
    print("\nFinal models (trained on all rows):")
    for code, info in tagger.info().items():
        print(f"  {code}: {info}")
    print(f"Saved to {args.out}")


if __name__ == "__main__":
    main()
