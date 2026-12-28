"""Report files that were added, updated or removed on data.gov.il since the data here was downloaded. Changes nothing.

    python check_new_data.py            exit code: 0 = nothing new, 1 = something changed, 2 = the check failed
    python check_new_data.py --save     after refreshing the data: remember the current state as the one we have
"""
import json
import re
import sys
from pathlib import Path
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent
VERSIONS = ROOT / "config" / "source_versions.json"
DATASET = "https://data.gov.il/api/3/action/package_show?id=02789da8-7a3e-4bfc-b771-1732b1cf403c"


def fetch_dataset():
    request = Request(DATASET, headers={"User-Agent": "datagov-external-client"})
    with urlopen(request, timeout=45) as response:
        return json.load(response)["result"]


def read_versions(dataset):
    """The title and the files of the dataset, by id."""
    files = {r["id"]: {"name": r["name"], "updated": r["last_modified"]} for r in dataset["resources"]}
    if not files:
        raise ValueError("the dataset has no files")
    return {"title": dataset["title"], "files": files}


def compare(old, new):
    changes = []
    if old["title"] != new["title"]:
        changes.append(f"title: {old['title']} -> {new['title']}")
    for id_, file in new["files"].items():
        before = old["files"].get(id_)
        if before is None:
            changes.append(f"new file: {file['name']} ({id_}, {file['updated']})")
        elif before != file:
            changes.append(f"updated file: {file['name']} ({id_}, {before['updated']} -> {file['updated']})")
    changes += [f"removed file: {f['name']} ({id_})" for id_, f in old["files"].items() if id_ not in new["files"]]
    years = lambda versions: {y for f in versions["files"].values() for y in re.findall(r"20\d\d", f["name"])}
    changes += [f"NEW YEAR: {year}" for year in sorted(years(new) - years(old))]
    return changes


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    try:
        current = read_versions(fetch_dataset())
        if "--save" in sys.argv:
            VERSIONS.write_text(json.dumps(current, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
            print(f"saved {len(current['files'])} files")
            sys.exit(0)
        found = compare(json.loads(VERSIONS.read_text(encoding="utf-8")), current)
    except (OSError, ValueError, KeyError) as error:
        print(f"check failed: {error!r}")
        sys.exit(2)
    print("\n".join(found) or "nothing new")
    sys.exit(1 if found else 0)
