"""What each accident column means, and an overview table for choosing which ones to keep."""
import pandas as pd

# column: (meaning, suggestion, why)
COLUMN_NOTES = {
    "accident_id": ("Accident number", "keep", "identifies the row"),
    "year": ("Year", "keep", "trends"),
    "month": ("Month", "keep", "seasons"),
    "weekday": ("Day of the week, 1 = Sunday", "keep", "when accidents happen"),
    "hour": ("Hour, 0-23", "keep", "when accidents happen"),
    "day_night": ("Day or night, by sunrise and sunset", "keep", "complete, unlike lighting"),
    "severity": ("Fatal, severe or light", "keep", "the main result"),
    "accident_type": ("Type of accident or collision", "keep", "what happened"),
    "road_type": ("City or non-city road, at a junction or not", "keep", "strong link to severity"),
    "speed_limit": ("Speed limit", "keep", "strong link to severity"),
    "locality_code": ("City code, 0 = not in a city", "keep", "needed to compare cities"),
    "district": ("District", "keep", "area comparison"),
    "sub_district": ("Sub-district", "keep", "area comparison"),
    "x": ("East coordinate, Israeli grid", "keep", "map"),
    "y": ("North coordinate, Israeli grid", "keep", "map"),
    "location_accuracy": ("How exact x and y are, 1 = exact", "keep", "needed to use the map correctly"),
    "road_1": ("Road number outside cities", "keep", "finds dangerous roads"),
    "lighting": ("Light conditions", "keep", "you chose it"),
    "weather": ("Weather", "keep", "you chose it"),
    "road_surface": ("Dry, wet and so on", "keep", "you chose it"),
    "crossing_location": ("Where the pedestrian crossed", "maybe", "only for pedestrian accidents"),
    "crossing_manner": ("How the pedestrian crossed", "maybe", "only for pedestrian accidents"),
    "day_type": ("Holiday, holiday eve or regular day", "keep", "you chose it"),
    "single_carriageway": ("Type of undivided road, 0 = divided", "keep", "you chose it"),
    "dual_carriageway": ("Type of divider, 0 = undivided", "keep", "you chose it"),
    "road_width": ("Road width", "keep", "you chose it"),
    "locality_type": ("City size and population group", "keep", "you chose it"),
    "street_1": ("Street code", "remove", "you decided: too detailed"),
    "street_2": ("Crossing street code", "remove", "you decided: too detailed"),
    "house_number": ("House number, 9999 = placeholder", "remove", "you decided: too detailed"),
    "case_type": ("Police case type", "remove", "same value in every row"),
    "time_slot": ("Quarter hour, 1-96", "remove", "hour is enough"),
    "geographic_area": ("Israel or Judea and Samaria", "remove", "district covers it"),
    "natural_region": ("Natural region", "remove", "sub_district is enough"),
    "municipal_status": ("City, local or regional council, 99 = local council or outside cities", "keep", "you chose it"),
    "police_unit": ("Police unit", "remove", "replaced by the police region found from x and y"),
    "urban_junction": ("City junction code", "keep", "you chose it"),
    "non_urban_junction": ("Non-city junction code", "keep", "you chose it"),
    "road_2": ("Second road at a non-city junction, 0 = none", "maybe", "with road_1 it names the junction"),
    "road_km": ("Position along the road", "remove", "x and y cover it"),
    "road_condition": ("Defects in the road", "keep", "you chose it"),
    "signs_markings": ("Defects in signs or markings", "keep", "you chose it"),
    "object_type": ("Object that was hit", "remove", "almost always unknown"),
    "object_distance": ("Distance of the object from the road", "remove", "almost always unknown"),
    "pedestrian_not_crossing": ("What a pedestrian who wasn't crossing did", "remove", "almost always unknown"),
    "crossing_direction": ("Direction the pedestrian crossed", "remove", "mostly unknown, little use"),
}


def column_overview(df, missing=-1, top=3):
    """One row per column. no_info_% counts blanks, the missing code, and codes that mean unknown."""
    rows = []
    for column, (meaning, suggestion, why) in COLUMN_NOTES.items():
        label = f"{column}_label"
        values = df[label] if label in df else df[column]
        no_info = df[column].isna() | (df[column] == missing)
        if label in df:
            no_info |= df[label].isna() | df[label].str.contains("לא ידוע", na=False)
        shares = values[~no_info].value_counts(normalize=True).head(top)
        rows.append(dict(
            column=column, meaning=meaning, no_info_pct=round(no_info.mean() * 100, 1), different_values=values[~no_info].nunique(),
            most_common=" | ".join(f"{v} {share:.0%}" for v, share in shares.items()), suggestion=suggestion, why=why,
        ))
    return pd.DataFrame(rows).set_index("column").rename(columns={"no_info_pct": "no_info_%"})
