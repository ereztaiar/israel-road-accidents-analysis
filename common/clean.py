"""Turn the raw yearly files into one labelled table."""
import csv
from pathlib import Path

import pandas as pd

COLUMNS = {  # CBS name -> English name
    "pk_teuna_fikt": "accident_id",
    "sug_tik": "case_type",
    "THUM_GEOGRAFI": "geographic_area",
    "SUG_DEREH": "road_type",
    "SEMEL_YISHUV": "locality_code",
    "REHOV1": "street_1",
    "REHOV2": "street_2",
    "BAYIT": "house_number",
    "ZOMET_IRONI": "urban_junction",
    "KVISH1": "road_1",
    "KVISH2": "road_2",
    "KM": "road_km",
    "ZOMET_LO_IRONI": "non_urban_junction",
    "YEHIDA": "police_unit",
    "SHNAT_TEUNA": "year",
    "HODESH_TEUNA": "month",
    "SHAA": "time_slot",
    "SUG_YOM": "day_type",
    "YOM_LAYLA": "day_night",
    "YOM_BASHAVUA": "weekday",
    "HUMRAT_TEUNA": "severity",
    "SUG_TEUNA": "accident_type",
    "HAD_MASLUL": "single_carriageway",
    "RAV_MASLUL": "dual_carriageway",
    "MEHIRUT_MUTERET": "speed_limit",
    "TKINUT": "road_condition",
    "ROHAV": "road_width",
    "SIMUN_TIMRUR": "signs_markings",
    "TEURA": "lighting",
    "MEZEG_AVIR": "weather",
    "PNE_KVISH": "road_surface",
    "SUG_EZEM": "object_type",
    "MERHAK_EZEM": "object_distance",
    "LO_HAZA": "pedestrian_not_crossing",
    "OFEN_HAZIYA": "crossing_manner",
    "MEKOM_HAZIYA": "crossing_location",
    "KIVUN_HAZIYA": "crossing_direction",
    "MAHOZ": "district",
    "NAFA": "sub_district",
    "EZOR_TIVI": "natural_region",
    "MAAMAD_MINIZIPALI": "municipal_status",
    "ZURAT_ISHUV": "locality_type",
    "STATUS_IGUN": "location_accuracy",
    "X": "x",
    "Y": "y",
}

# Accident column -> table number in the CBS dictionary. The dictionary does not state this link;
# it was matched by name and checked against the codes in the data.
LABEL_TABLES = {
    "police_unit": 1, "road_type": 2, "severity": 4, "accident_type": 5, "single_carriageway": 10,
    "dual_carriageway": 11, "speed_limit": 12, "road_condition": 13, "road_width": 14, "signs_markings": 15,
    "lighting": 16, "weather": 18, "road_surface": 19, "object_type": 21, "object_distance": 22,
    "pedestrian_not_crossing": 23, "crossing_manner": 24, "crossing_location": 25, "crossing_direction": 26, "day_type": 37,
    "day_night": 38, "weekday": 39, "month": 60, "geographic_area": 68, "district": 77,
    "municipal_status": 78, "sub_district": 79, "natural_region": 80, "locality_type": 81, "time_slot": 93,
}


def read_dictionary(path):
    """Return {table: {code: label}}. Parsed line by line: some labels hold a stray quote."""
    tables = {}
    for line in Path(path).read_text(encoding="utf-8").splitlines()[1:]:
        table, code, label = next(csv.reader([line]))[:3]
        tables.setdefault(int(table), {})[int(code)] = label.strip()
    return tables


def rename_columns(raw):
    """Give the CBS columns English names. A new or missing column in a source file is an error."""
    if set(raw.columns) != set(COLUMNS):
        raise ValueError(f"unexpected columns: {sorted(set(raw.columns) ^ set(COLUMNS))}")
    return raw.rename(columns=COLUMNS)


def column_mapping(tables):
    """One row per accident column and code: column, source_column, table, table_name, code, label."""
    source = {english: cbs for cbs, english in COLUMNS.items()}
    rows = [
        (column, source[column], table, tables[0].get(table, ""), code, label)
        for column, table in LABEL_TABLES.items() for code, label in tables[table].items()
    ]
    return pd.DataFrame(rows, columns=["column", "source_column", "table", "table_name", "code", "label"])


def add_labels(df, tables):
    """Add a <column>_label for each coded column. Unknown codes stay empty."""
    for column, table in LABEL_TABLES.items():
        df[f"{column}_label"] = df[column].map(tables[table])
    # Every accident in the Judea and Samaria district carries sub-district code 77, which the
    # dictionary calls Hebron. It covers the whole district, so use the district's name.
    west_bank = df["district"] == 7
    df.loc[west_bank, "sub_district_label"] = df.loc[west_bank, "district_label"]
    # Accidents outside cities carry code 99, which the dictionary calls "local council" for
    # municipal_status and does not explain for locality_type.
    outside = df["locality_code"] == 0
    for column in ("municipal_status", "locality_type"):
        df.loc[outside & (df[column] == 99), f"{column}_label"] = "מחוץ ליישוב"
    return df


def add_hour(df):
    """time_slot is a quarter-hour slot: 1 = 00:00-00:14 ... 96 = 23:45-23:59."""
    df["hour"] = ((df["time_slot"] - 1) // 4).where(df["time_slot"].between(1, 96))
    return df
