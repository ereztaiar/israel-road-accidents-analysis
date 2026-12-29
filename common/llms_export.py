"""Write llms.txt: the main results in English, as plain text that AI tools can read without running the site."""
import json
from pathlib import Path

import pandas as pd

from common.kaggle_export import LICENSE_URL, LOCALITIES, SOURCE_URL
from common.map_layers import list_misplaced, on_map

OUT_DIR = Path("chart_data")
SITE_URL = "https://ereztaiar.github.io/israel-road-accidents-analysis/"
KAGGLE_URL = "https://www.kaggle.com/datasets/ereztaiar/israel-road-accidents-2020-2024"

# The "unknown" codes of the road and weather columns, as in notebook 05.
NO_DETAILS = {"road_condition": [0], "road_width": [0], "speed_limit": [0], "signs_markings": [5], "weather": [9], "road_surface": [9], "lighting": [6, 11]}


def count(table, by):
    """Accidents by severity for each value of `by`, most accidents first."""
    severity = pd.DataFrame({
        by: table[by], "accidents": 1, "fatal": table["severity"] == 1, "severe": table["severity"] == 2,
        "light": table["severity"] == 3, "pedestrian_accidents": table["accident_type"] == 1,
    })
    out = severity.groupby(by).sum().astype(int)
    out["fatal_percent"] = (out["fatal"] / out["accidents"] * 100).round(1)
    return out.reset_index().sort_values(["accidents", by], ascending=[False, True])


def count_roads(table):
    """As on the site: a junction of two numbered roads counts for both. Accidents in cities have no road number."""
    located = on_map(table)
    first = located.assign(road=located["road_1"])
    second = located[located["road_2"] != located["road_1"]].assign(road=located["road_2"])
    roads = pd.concat([first, second])
    return count(roads[roads["road"] > 0], "road")


def write_localities(table):
    """The locality of each accident, for the question box: positions match map_accidents.json, which has only the accidents on the map.

    Also the accidents that were left out because of a wrong location, for the note below the map.
    """
    hebrew = pd.read_csv(LOCALITIES, encoding="utf-8", dtype=str)
    names = dict(zip(hebrew["סמל_ישוב"].astype(int), hebrew["שם_ישוב"].str.strip()))
    codes = on_map(table)["locality_code"]
    known = [code for code in codes.value_counts().index if code in names]  # most accidents first
    position = {code: i for i, code in enumerate(known)}
    data = {"names": [names[code] for code in known], "locality": [position.get(code, -1) for code in codes]}
    data["misplaced"] = [[names[row["locality_code"]], names[row["near"]], row["months"]] for row in list_misplaced(table)]
    (OUT_DIR / "map_localities.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def markdown(table):
    lines = [table.columns, ["---"] * table.shape[1], *table.itertuples(index=False)]
    return "\n".join("| " + " | ".join(str(value) for value in line) + " |" for line in lines)


def write_llms(table):
    first, last = table["year"].min(), table["year"].max()
    years = f"{first}-{last}"
    # As on the map: a wrong location also gives a wrong police region.
    unlocated, misplaced = table["x"].isna().sum(), table["x"].notna().sum() - len(on_map(table))
    table = table.assign(police_region=table["police_region"].where(table.index.isin(on_map(table).index), "Unknown"))
    roads = count_roads(table)
    localities = count(table[~table["locality_name"].isin(["Outside localities", "Not listed"])], "locality_name")
    known_speed = table[table["speed_limit"] != 0]
    ordered = lambda by, data=table, code=None: count(data, by).sort_values(
        by, key=(lambda s: s.map(data.drop_duplicates(by).set_index(by)[code])) if code else None)

    severe = table[table["severity"] == 2]
    no_details = severe[severe[list(NO_DETAILS)].isin(NO_DETAILS).all(axis=1)]["year"].value_counts()
    severe = severe["year"].value_counts()
    severe_note = ""
    if 2 * (no_details.get(last, 0) - no_details.get(first, 0)) > severe[last] - severe[first] > 0:
        severe_note = (f"- Severe accidents rose from {severe[first]:,} in {first} to {severe[last]:,} in {last}. Most of the rise is in rows where all road and weather details are "
                       f"unknown (from {no_details.get(first, 0):,} to {no_details.get(last, 0):,}), so part of it may come from how accidents are recorded.\n")

    text = f"""# Road accidents with casualties in Israel, {years}

> {len(table):,} accidents recorded by the police in {years}: {(table['severity'] == 1).sum():,} fatal, {(table['severity'] == 2).sum():,} severe and {(table['severity'] == 3).sum():,} light. Analysis of public files of the Israel Central Bureau of Statistics (CBS), with an interactive map in Hebrew.

Read this before using the numbers:

- One row in the source is one accident, not one person. The number of people hurt or killed is not in the files. Severity is the worst injury in the accident.
- These are counts, not risk. They are not adjusted for population or traffic, so they do not show which place or road is more dangerous.
- Only accidents reported to the police and investigated are included. According to the CBS, changes in when the police open a case affect comparisons between years. 2020 was also a COVID-19 year.
{severe_note}- fatal_percent is the share of fatal accidents among the recorded accidents in that row.
- Road numbers are recorded only outside localities. An accident at a junction of two numbered roads counts for both. The road tables leave out the {unlocated} accidents without a recorded location and the {misplaced} whose recorded location is far from their city, as on the map.

## Pages and files

- [Site]({SITE_URL}): charts and an interactive map, in Hebrew
- [All numbered roads]({SITE_URL}roads.csv): accidents by severity for {len(roads)} roads
- [All localities]({SITE_URL}localities.csv): accidents by severity for {len(localities)} cities, towns and villages
- [Full table on Kaggle]({KAGGLE_URL}): one row per accident, 61 columns, in English
- [Code](https://github.com/ereztaiar/israel-road-accidents-analysis): how the data was cleaned and counted

## Source and license

- [Source files]({SOURCE_URL}): CBS, road accidents with casualties, public use files {years}
- [CBS license]({LICENSE_URL}): use is allowed with credit to the source. The CBS does not endorse this site.

## By year

{markdown(count(table, 'year').sort_values('year'))}

## By police region

{markdown(count(table, 'police_region'))}

## Numbered roads with the most accidents

{markdown(roads.head(25))}

## Localities with the most accidents

{markdown(localities.head(25))}

## By road type

{markdown(count(table, 'road_type_label'))}

## By speed limit

Leaves out {len(table) - len(known_speed):,} accidents with an unknown speed limit.

{markdown(ordered('speed_limit_label', known_speed, 'speed_limit'))}

## By type of accident

{markdown(count(table, 'accident_type_label'))}

## By day of the week

{markdown(ordered('weekday_label', code='weekday'))}

## By hour

{markdown(count(table, 'hour').sort_values('hour'))}
"""
    (OUT_DIR / "llms.txt").write_text(text, encoding="utf-8", newline="\n")
    roads.to_csv(OUT_DIR / "roads.csv", index=False, encoding="utf-8")
    localities.to_csv(OUT_DIR / "localities.csv", index=False, encoding="utf-8")
    write_localities(table)
    return text
