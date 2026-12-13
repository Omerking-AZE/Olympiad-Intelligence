"""Build the compact official AoPS IMO problem-reference catalog.

Each entry preserves the AoPS Wiki URL and supplied solution text for exact
statement matching. The catalogue does not provide an official numeric
difficulty rating for each contest problem.
"""
from pathlib import Path
import re

import pandas as pd
from datasets import load_dataset

OUTPUT_PATH = Path("data/metadata/external_problem_catalog.csv")
DATASET_NAME = "kylemontgomery/imo"


def parse_imo_id(value):
    match = re.fullmatch(r"IMO-(\d{4})-(\d+)", str(value).strip())
    if not match:
        return None, None
    return int(match.group(1)), int(match.group(2))


def clean(value):
    if value is None:
        return ""
    try:
        if pd.isna(value):
            return ""
    except (TypeError, ValueError):
        pass
    return str(value).strip()


def join_solutions(value):
    """Normalize list/tuple/NumPy-array solution fields without ambiguous truth tests."""
    if value is None:
        return ""
    if isinstance(value, str):
        return value.strip()

    # Hugging Face Arrow/Pandas columns can expose nested values as NumPy arrays.
    # Convert arrays to native Python lists before testing or iterating them.
    if hasattr(value, "tolist"):
        value = value.tolist()

    if value is None:
        return ""
    if isinstance(value, str):
        return value.strip()
    if not isinstance(value, (list, tuple)):
        text = str(value).strip()
        return "" if text.lower() in {"nan", "none"} else text

    parts = []
    for item in value:
        if item is None:
            continue
        if hasattr(item, "tolist"):
            item = item.tolist()
        if isinstance(item, (list, tuple)):
            item = "\\n".join(str(part).strip() for part in item if part is not None)
        text = str(item).strip()
        if text and text.lower() not in {"nan", "none"}:
            parts.append(text)
    return "\\n\\n---\\n\\n".join(parts)


def main():
    print(f"Loading AoPS IMO catalogue: {DATASET_NAME}")
    dataset = load_dataset(DATASET_NAME, split="train")
    frame = dataset.to_pandas()
    records = []

    for _, row in frame.iterrows():
        year, number = parse_imo_id(row.get("id"))
        if year is None:
            continue
        records.append({
            "competition": "IMO",
            "year": year,
            "problem_number": number,
            "title": f"IMO {year} P{number}",
            "problem_id_external": clean(row.get("id")),
            "problem_text": clean(row.get("problem")),
            "solutions_text": join_solutions(row.get("solutions")),
            "source": "AoPS Wiki",
            "source_url": clean(row.get("source")),
        })

    result = pd.DataFrame(records)
    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    result.to_csv(OUTPUT_PATH, index=False)
    print(f"Saved {len(result):,} AoPS IMO references to {OUTPUT_PATH}")


if __name__ == "__main__":
    main()
