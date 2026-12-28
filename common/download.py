"""Download the files listed in config/sources.json to data/raw as UTF-8 CSVs."""
import csv
import json
from pathlib import Path

import requests

SOURCES = Path("config/sources.json")
RAW_DIR = Path("data/raw")
PAGE_SIZE = 10_000


def fetch_all(url, get=requests.get):
    """Read every page of a data.gov.il datastore link. Returns (columns, records)."""
    columns, records = [], []
    while True:
        response = get(url, params={"limit": PAGE_SIZE, "offset": len(records), "sort": "_id"}, timeout=120)
        response.raise_for_status()
        result = response.json()["result"]
        columns = [f["id"] for f in result["fields"] if f["id"] != "_id"]
        records += result["records"]
        if not result["records"] or len(records) >= result["total"]:
            break
    if len(records) != result["total"]:
        raise ValueError(f"{url}: got {len(records)} rows, expected {result['total']}")
    return columns, records


def write_csv(path, columns, records):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".part")
    with open(tmp, "w", encoding="utf-8", newline="") as f:
        if len(columns) == 1 and "," in columns[0]:
            # The dictionary reaches the API as one text column that is itself CSV lines.
            f.write(columns[0] + "\n")
            f.writelines(r[columns[0]] + "\n" for r in records)
        else:
            writer = csv.writer(f)
            writer.writerow(columns)
            writer.writerows([r[c] for c in columns] for r in records)
    tmp.replace(path)


def download_all(force=False):
    for source in json.loads(SOURCES.read_text(encoding="utf-8"))["files"]:
        if not source["enabled"]:
            continue
        path = RAW_DIR / f"{source['name']}.csv"
        if path.exists() and not force:
            print(f"exists      {path}")
            continue
        columns, records = fetch_all(source["url"])
        write_csv(path, columns, records)
        print(f"downloaded  {path}  {len(records):,} rows")
