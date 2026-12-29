"""Write the joined table with English labels, a codebook and a description, ready to upload to Kaggle."""
import json
import re
from pathlib import Path

import pandas as pd
import requests

from common.clean import COLUMNS
from common.download import fetch_all, write_csv
from common.map_layers import on_map

OUT_DIR = Path("data/export/kaggle")
ENGLISH = Path("config/english_labels.json")
DESCRIPTION = Path("config/kaggle_description.md")
LOCALITIES = Path("data/raw/localities.csv")
# Israel's list of localities, with official English spelling (Population and Immigration Authority).
LOCALITIES_URL = "https://data.gov.il/api/3/action/datastore_search?resource_id=5c78e9fa-c2e2-4771-93ff-7f400a12f7ba"
LICENSE_URL = "https://www.cbs.gov.il/en/Pages/Enduser-license.aspx"
SOURCE_URL = "https://data.gov.il/he/datasets/lamas/2023-puf"


def download_localities(force=False):
    if LOCALITIES.exists() and not force:
        return
    get = lambda url, **options: requests.get(url, headers={"User-Agent": "datagov-external-client"}, **options)
    write_csv(LOCALITIES, *fetch_all(LOCALITIES_URL, get))


def title_case(name):
    """The list is in capitals: BE'ER SHEVA -> Be'er Sheva."""
    return re.sub(r"(^|[\s\-(])([a-z])", lambda m: m[1] + m[2].upper(), name.strip().lower())


def read_localities(fixes):
    """Locality code -> (English name, Hebrew name)."""
    table = pd.read_csv(LOCALITIES, encoding="utf-8", dtype=str).fillna("")
    names = {}
    for code, hebrew, latin in zip(table["סמל_ישוב"].astype(int), table["שם_ישוב"], table["שם_ישוב_לועזי"]):
        names[code] = (fixes.get(str(code)) or title_case(latin), hebrew.strip())
    return names


def translate(df, english, localities):
    """The table with English values only. A value without a translation is an error, not a gap."""
    out = pd.DataFrame(index=df.index)
    for column in english["column_order"]:
        if column in english["labels"]:
            codes = english["labels"][column]
            missing = sorted(set(df[column].unique()) - {int(code) for code in codes})
            if missing:
                raise ValueError(f"{column}: no English label for {missing}")
            out[column] = df[column]
            out[f"{column}_label"] = df[column].map({int(code): label for code, label in codes.items()})
        elif column in english["names"]:
            missing = sorted(set(df[column].unique()) - set(english["names"][column]))
            if missing:
                raise ValueError(f"{column}: no English name for {missing}")
            out[column] = df[column].map(english["names"][column])
        elif column == "locality_code":
            out[column] = df[column]
            name = lambda code: "Outside localities" if code == 0 else localities.get(code, ("", ""))[0] or "Not listed"
            out["locality_name"] = df[column].map({code: name(code) for code in df[column].unique()})
        else:
            out[column] = df[column]
    # Code 99 means both "local council" and "outside localities", so the locality decides.
    outside = (df["locality_code"] == 0) & (df["municipal_status"] == 99)
    out.loc[outside, "municipal_status_label"] = "Outside localities"
    out["latitude"], out["longitude"] = df["latitude"].round(6), df["longitude"].round(6)
    return out


def build_codebook(df, english, localities):
    """One row per code or name: column, code, English, Hebrew, accidents."""
    rows = []
    for column, codes in english["labels"].items():
        hebrew = {}
        if f"{column}_label" in df:
            known = df.dropna(subset=[f"{column}_label"])
            hebrew = known.groupby(column)[f"{column}_label"].agg(lambda s: " / ".join(sorted(s.unique()))).to_dict()
        counts = df[column].value_counts()
        for code, label in codes.items():
            if int(code) in counts:
                label = "Local council / Outside localities" if (column, code) == ("municipal_status", "99") else label
                rows.append((column, int(code), label, hebrew.get(int(code), ""), counts[int(code)]))
    for column, names in english["names"].items():
        counts = df[column].value_counts()
        rows += [(column, "", name, hebrew, counts[hebrew]) for hebrew, name in names.items() if hebrew in counts]
    for code, count in df["locality_code"].value_counts().sort_index().items():
        name, hebrew = ("Outside localities", "") if code == 0 else localities.get(code, ("", ""))
        rows.append(("locality_code", code, name or "Not listed", hebrew, count))
    return pd.DataFrame(rows, columns=["column", "code", "label_en", "label_he", "accidents"])


def build_columns(table, english):
    """One row per column of the table: name, meaning, original CBS name."""
    source = {name: cbs for cbs, name in COLUMNS.items()}
    rows = []
    for column in table:
        base = column.removesuffix("_label")
        meaning = english["columns"].get(column) or f"English label of {base}"
        rows.append((column, meaning, source.get(column, ""), str(table[column].dtype).replace("object", "str")))
    return pd.DataFrame(rows, columns=["column", "description", "cbs_name", "type"])


def describe_file(path, description, columns):
    fields = [{"name": name, "description": meaning} for name, meaning in columns.items()]
    return {"path": path, "description": description, "schema": {"fields": fields}}


def misplaced_table(table):
    """A Markdown table of the accidents whose location is far from their locality, and how many there are.

    Fails if the two codes in the table also fit other accidents, because readers use them to find the rows.
    """
    keys = ["locality_name", "locality_code", "urban_junction"]
    wrong = table[table["x"].notna() & ~table.index.isin(on_map(table).index)]
    rows = wrong.groupby(keys).size().rename("accidents").reset_index().sort_values(["accidents", "locality_name"], ascending=[False, True])
    found = table.merge(rows[keys[1:]], on=keys[1:])
    if len(found) != len(wrong):
        raise ValueError(f"The codes fit {len(found)} accidents, not {len(wrong)}")
    lines = [["Locality", "locality_code", "urban_junction", "Accidents"], ["---"] * 4, *rows.itertuples(index=False)]
    return "\n".join("| " + " | ".join(str(value) for value in line) + " |" for line in lines), len(wrong)


def export_kaggle(df):
    english = json.loads(ENGLISH.read_text(encoding="utf-8"))
    localities = read_localities(english["locality_fixes"])
    table = translate(df, english, localities)
    columns = build_columns(table, english)
    codebook = build_codebook(df, english, localities)
    first, last = df["year"].min(), df["year"].max()

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    table.to_csv(OUT_DIR / "accidents.csv", index=False, encoding="utf-8")
    columns.to_csv(OUT_DIR / "columns.csv", index=False, encoding="utf-8-sig")
    codebook.to_csv(OUT_DIR / "codebook.csv", index=False, encoding="utf-8-sig")

    wrong_locations, misplaced = misplaced_table(table)
    values = {
        "years": f"{first}-{last}", "accidents": f"{len(df):,}", "column_count": table.shape[1],
        "fatal": f"{(df['severity'] == 1).sum():,}", "severe": f"{(df['severity'] == 2).sum():,}",
        "light": f"{(df['severity'] == 3).sum():,}", "exact": f"{(df['location_accuracy'] == 1).mean():.0%}",
        "no_location": int(df["x"].isna().sum()), "misplaced": misplaced, "misplaced_table": wrong_locations, "source": SOURCE_URL, "license": LICENSE_URL,
    }
    description = DESCRIPTION.read_text(encoding="utf-8").format(**values)
    metadata = {
        "title": f"Israel Road Accidents {first}-{last}",
        "subtitle": "Every recorded accident with casualties: place, time, road and severity",
        "id": "ereztaiar/israel-road-accidents-2020-2024",
        "licenses": [{"name": "other"}],
        "keywords": ["transportation", "geospatial analysis", "middle east"],
        "expectedUpdateFrequency": "annually",
        "userSpecifiedSources": f"Israel Central Bureau of Statistics (CBS), road accidents with casualties, public use files {first}-{last}, {SOURCE_URL}",
        "description": description,
        "resources": [
            describe_file("accidents.csv", "One row per accident", dict(zip(columns["column"], columns["description"]))),
            describe_file("codebook.csv", "Every code in accidents.csv, in English and Hebrew", {
                "column": "Column of accidents.csv that the code belongs to",
                "code": "The code, as it appears in that column",
                "label_en": "Meaning in English, translated by hand",
                "label_he": "Meaning in Hebrew, from the CBS dictionary",
                "accidents": "Number of accidents with this code",
            }),
            describe_file("columns.csv", "What each column means, with its original CBS name", {
                "column": "Column of accidents.csv",
                "description": "What the column means",
                "cbs_name": "Its name in the original CBS files. Empty for columns that were added here",
                "type": "Data type of the column",
            }),
        ],
    }
    # For Kaggle's command line tool. In the browser, the description is pasted from DESCRIPTION.md.
    (OUT_DIR / "dataset-metadata.json").write_text(json.dumps(metadata, ensure_ascii=False, indent=2), encoding="utf-8")
    (OUT_DIR / "DESCRIPTION.md").write_text(description, encoding="utf-8")
    return table, columns, codebook
