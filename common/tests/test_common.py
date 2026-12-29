import json
import pandas as pd
import shapely
import pytest

from check_new_data import compare
from common import chart_data_export, map_layers
from common.clean import COLUMNS, LABEL_TABLES, add_hour, add_labels, column_mapping, read_dictionary, rename_columns
from common.columns import COLUMN_NOTES, column_overview
from common.map_layers import UNKNOWN, add_regions, find_area, find_junctions, find_routes, merge_regions, write_accidents, write_geojson
from common.download import fetch_all, write_csv
from common.kaggle_export import misplaced_table, title_case, translate
from common.llms_export import count_roads


class FakeResponse:
    def __init__(self, result):
        self.result = result

    def raise_for_status(self):
        pass

    def json(self):
        return {"result": self.result}


def fake_get(rows, total):
    def get(url, params, timeout):
        start = params["offset"]
        page = [{"_id": i, "a": i} for i in rows[start:start + 2]]
        return FakeResponse({"fields": [{"id": "_id"}, {"id": "a"}], "records": page, "total": total})
    return get


def test_fetch_all_reads_every_page():
    columns, records = fetch_all("u", get=fake_get([1, 2, 3, 4, 5], 5))
    assert columns == ["a"]
    assert [r["a"] for r in records] == [1, 2, 3, 4, 5]


def test_fetch_all_rejects_short_download():
    with pytest.raises(ValueError):
        fetch_all("u", get=fake_get([1, 2, 3], 5))


def test_dictionary_round_trip(tmp_path):
    column = "MS_TAVLA,KOD,TEUR"
    path = tmp_path / "d.csv"
    write_csv(path, [column], [{column: '4,1,קטלנית'}, {column: '12,1,"עד 50 קמ""ש"'}, {column: '28,1111,"'}])
    assert read_dictionary(path) == {4: {1: "קטלנית"}, 12: {1: 'עד 50 קמ"ש'}, 28: {1111: ""}}


def test_hour_from_quarter_slot():
    hours = add_hour(pd.DataFrame({"time_slot": [1, 4, 5, 96, 99]}))["hour"]
    assert hours[:4].tolist() == [0, 0, 1, 23]
    assert pd.isna(hours[4])


def test_column_mapping_lists_each_code():
    tables = {0: {4: "חומרת התאונה"}, **{t: {1: "x"} for t in LABEL_TABLES.values()}}
    mapping = column_mapping(tables)
    assert len(mapping) == len(LABEL_TABLES)
    assert mapping.set_index("column").loc["severity"].tolist() == ["HUMRAT_TEUNA", 4, "חומרת התאונה", 1, "x"]


def test_rename_columns_rejects_unknown_columns():
    with pytest.raises(ValueError):
        rename_columns(pd.DataFrame({"SHAA": [1], "NEW": [2]}))


def test_column_notes_cover_every_column():
    assert set(COLUMN_NOTES) == set(COLUMNS.values()) | {"hour"}


def test_column_overview_counts_every_kind_of_missing():
    data = {column: [1, 2, 3, 4] for column in COLUMN_NOTES}
    data |= {"severity": [1, 0, 9, -1], "severity_label": ["קטלנית", None, "לא ידוע", None], "road_1": [4, 4, -1, None]}
    overview = column_overview(pd.DataFrame(data))
    assert overview.loc["severity", "no_info_%"] == 75
    assert overview.loc["road_1", ["no_info_%", "most_common"]].tolist() == [50, "4.0 100%"]


def test_places_outside_cities_are_not_called_local_councils():
    df = pd.DataFrame({column: [1, 1] for column in LABEL_TABLES} | {"locality_code": [0, 5000], "municipal_status": [99, 99]})
    tables = {table: {1: "x", 99: "מועצה מקומית"} for table in LABEL_TABLES.values()}
    assert add_labels(df, tables)["municipal_status_label"].tolist() == ["מחוץ ליישוב", "מועצה מקומית"]


def two_regions():
    return pd.DataFrame({
        "police_region": ["a", "b"], "police_district": ["d", "d"],
        "geometry": [shapely.box(219000, 626000, 220000, 627000), shapely.box(220000, 626000, 221000, 627000)],
    })


def test_add_regions():
    # The first point is the origin of the Israeli grid. The others: second area, outside both, no location.
    df = add_regions(pd.DataFrame({"x": [219529, 220500, 0, None], "y": [626907, 626500, 0, None]}), two_regions())
    assert df["police_region"].tolist() == ["a", "b", UNKNOWN, UNKNOWN]
    assert (df.loc[0, "latitude"], df.loc[0, "longitude"]) == pytest.approx((31.7344, 35.2045), abs=0.001)
    assert df["latitude"].isna().tolist() == [False, False, False, True]


def test_point_on_a_shared_border_is_counted_once():
    assert find_area([220000], [626500], two_regions()["geometry"]).tolist() == [0]


def stations(names):
    return pd.DataFrame({
        "TahanaName": names, "MerhavName": ["שפלה", "אייל"], "MahozName": ["מרכז", "מרכז"],
        "geometry": list(two_regions()["geometry"]),
    })


def test_split_region_goes_back_to_its_former_region():
    regions = merge_regions(stations(["תחנת לוד", "תחנת מודיעין"]))
    assert regions["police_region"].tolist() == ["שפלה"]
    assert shapely.area(regions["geometry"][0]) == 2_000_000


def test_unknown_station_in_the_split_region_is_an_error():
    with pytest.raises(ValueError, match="former region"):
        merge_regions(stations(["תחנת לוד", "תחנה חדשה"]))


def junction_accidents():
    return pd.DataFrame({
        "x": [219500.0, 219500.0, 220500.0, 220600.0, 219529.0], "y": [626500.0] * 4 + [626907.0],
        "locality_code": 0, "road_type": [3, 3, 3, 1, 4], "location_accuracy": [1, 1, 1, 1, 3], "road_1": [4, 4, 4, -1, 4], "road_2": [85, 0, 85, -1, 0],
        "year": [2020, 2021, 2020, 2020, 2020], "month": [1, 2, 12, 1, 1], "severity": [1, 3, 2, 3, 3], "accident_type": [1, 2, 2, 2, 2],
    })


def test_junction_names():
    names = pd.DataFrame({"name": ["named"], "geometry": [shapely.points(219550, 626500)]})
    assert find_junctions(junction_accidents(), names)["name"].tolist() == ["named", "צומת בכביש 4 / 85", "צומת עירוני"]


def test_spots_of_one_junction(tmp_path):
    # Two spots near two points of the same junction, and a far place with the same name.
    names = pd.DataFrame({"name": ["same"] * 3, "geometry": shapely.points([219500, 219650, 240000], [626500] * 3)})
    df = pd.DataFrame({
        "x": [219500.0, 219650.0, 219650.0, 240000.0, 230000.0], "y": [626500.0] * 5,
        "locality_code": 0, "road_type": 3, "location_accuracy": 1, "road_1": 4, "road_2": 0,
        "year": 2020, "month": 1, "severity": 3, "accident_type": 2,
    })
    junctions = find_junctions(df, names).set_index("x")
    assert junctions["junction"].to_dict() == {219500: 0, 219650: 0, 230000: 1, 240000: 2}
    assert junctions.loc[219500, "junction_x"] == 219650  # the spot with the most accidents
    data = write_accidents(add_regions(df, two_regions()), two_regions(), junctions.reset_index(), tmp_path / "map.json")
    assert data["junction"] == [0, 0, 0, 2, 1]
    assert [name for name, *_ in data["junctions"]] == ["same", "צומת בכביש 4", "same"]


def test_accidents_far_from_their_city_are_not_on_the_map(tmp_path):
    # City 7 has one accident 50 km away and one without a location. Outside cities (0), any distance is fine.
    df = pd.concat([junction_accidents()] * 2, ignore_index=True)
    df["locality_code"] = [7] * 7 + [0] * 3
    df.loc[3, "x"], df.loc[4, "x"], df.loc[9, "x"] = 270600.0, None, 270600.0
    assert map_layers.on_map(df).index.tolist() == [0, 1, 2, 5, 6, 7, 8, 9]
    names = pd.DataFrame({"name": ["named"], "geometry": [shapely.points(219550, 626500)]})
    data = write_accidents(add_regions(df, two_regions()), two_regions(), find_junctions(df, names), tmp_path / "map.json")
    assert data["misplaced"] == 1 and len(data["month"]) == 8
    df.loc[0, "locality_code"] = 8
    assert map_layers.list_misplaced(df) == [{"locality_code": 7, "near": 7, "months": ["2020-01"]}]


def test_accidents_file(tmp_path):
    names = pd.DataFrame({"name": ["named"], "geometry": [shapely.points(219550, 626500)]})
    df = add_regions(junction_accidents(), two_regions())
    data = write_accidents(df, two_regions(), find_junctions(df, names), tmp_path / "map.json")
    assert data["month"] == [0, 13, 11, 0, 0]
    assert data["flags"] == [1 + 4 + 8, 3 + 8, 2 + 8, 3 + 8, 3]
    assert data["region"] == [0, 0, 1, 1, 0]
    assert data["junction"] == [0, 0, 1, 2, -1]
    assert data["road"] == df["road_1"].clip(lower=0).tolist() and data["road2"] == df["road_2"].clip(lower=0).tolist()
    assert min(data["road"] + data["road2"]) >= 0


def test_geojson_keeps_the_properties(tmp_path):
    regions = two_regions()
    write_geojson(regions.drop(columns="geometry"), tmp_path / "map.geojson", list(regions["geometry"]))
    features = json.loads((tmp_path / "map.geojson").read_text(encoding="utf-8"))["features"]
    assert [f["properties"]["police_region"] for f in features] == ["a", "b"]
    assert features[0]["geometry"]["coordinates"][0][0] == pytest.approx([35.21, 31.73], abs=0.02)


def test_clearing_one_notebook_keeps_the_charts_of_the_others(tmp_path, monkeypatch):
    monkeypatch.setattr(chart_data_export, "CHART_DATA", tmp_path / "chart_data.json")
    for chart, notebook in [("old", "05_analysis"), ("map", "06_map")]:
        chart_data_export.export_chart_data(chart, "", "", notebook, "bar", pd.DataFrame({"a": [1]}))
    chart_data_export.clear_charts("05_analysis")
    assert [c["id"] for c in json.loads((tmp_path / "chart_data.json").read_text(encoding="utf-8"))] == ["map"]


def test_routes_use_the_shortest_way_and_leave_other_roads_out():
    # Road 1 is straight from A to B. Road 2 is a detour. Road 3 leads nowhere, and road 9 isn't connected.
    roads = pd.DataFrame({"number": [1, 2, 3, 9], "geometry": [
        shapely.LineString([(0, 0), (10_000, 0)]), shapely.LineString([(0, 0), (5_000, 5_000), (10_000, 0)]),
        shapely.LineString([(5_000, 0), (5_000, -3_000)]), shapely.LineString([(0, 300), (100, 300)]),
    ]})
    cities = pd.DataFrame({"name": ["A", "B"], "x": [0, 10_000], "y": [200, 200]})
    pairs, routes = find_routes(cities, roads)
    assert pairs.to_dict("records") == [{"from": "A", "to": "B", "km": 10.0, "main_roads": "1"}]
    assert routes["number"].tolist() == [1]


def test_cities_are_the_biggest_registered_ones(tmp_path, monkeypatch):
    monkeypatch.setattr(map_layers, "RAW_DIR", tmp_path)
    monkeypatch.setattr(map_layers, "CITY_LOCATIONS", tmp_path / "cities.csv")
    (tmp_path / "population.csv").write_text("סמל_ישוב,שם_ישוב,סהכ\n0,לא רשום,900\n1,קטנה ,10\n2,גדולה ,500\n", encoding="utf-8")
    (tmp_path / "cities.csv").write_text("City,Latitude,Longitude\nגדולה,31.7,35.2\nקטנה,32,35\n", encoding="utf-8")
    assert map_layers.read_cities(1, [])[["name", "population"]].to_dict("records") == [{"name": "גדולה", "population": 500}]
    assert map_layers.read_cities(1, ["קטנה"])["name"].tolist() == ["גדולה", "קטנה"]
    with pytest.raises(ValueError, match="אין כזו"):
        map_layers.read_cities(1, ["אין כזו"])


def test_new_data_check_reports_added_updated_and_removed_files():
    old = {"title": "2020-2024", "files": {"a": {"name": "data - 2024", "updated": "1"}, "b": {"name": "old", "updated": "1"}}}
    new = {"title": "2020-2025", "files": {"a": {"name": "data - 2024", "updated": "2"}, "c": {"name": "data - 2025", "updated": "2"}}}
    assert compare(old, old) == []
    changes = "\n".join(compare(old, new))
    for part in ["title: 2020-2024 -> 2020-2025", "updated file: data - 2024", "new file: data - 2025", "removed file: old", "NEW YEAR: 2025"]:
        assert part in changes


def test_kaggle_labels_cover_every_known_code_and_fail_on_a_new_one():
    assert title_case("BE'ER SHEVA") == "Be'er Sheva" and title_case("MERHAVYA(QIBBUZ)") == "Merhavya(Qibbuz)"
    english = {"column_order": ["severity", "locality_code", "municipal_status"], "names": {},
               "labels": {"severity": {"1": "Fatal"}, "municipal_status": {"99": "Local council"}}}
    df = pd.DataFrame({"severity": [1, 1], "locality_code": [0, 7], "municipal_status": [99, 99], "latitude": [31.0, None], "longitude": [35.0, None]})
    table = translate(df, english, {7: ("Seven", "שבע")})
    assert table["locality_name"].tolist() == ["Outside localities", "Seven"]
    assert table["municipal_status_label"].tolist() == ["Outside localities", "Local council"]
    with pytest.raises(ValueError, match="severity"):
        translate(df.assign(severity=[1, 5]), english, {})


def test_the_codes_of_wrong_locations_fit_only_them():
    table = pd.DataFrame({"locality_name": "City", "locality_code": 7, "urban_junction": [1, 1, 2, 3], "x": [0.0, 0.0, 50_000.0, None], "y": 0.0})
    text, count = misplaced_table(table)
    assert count == 1 and text.splitlines()[2:] == ["| City | 7 | 2 | 1 |"]
    table.loc[1, "urban_junction"] = 2
    with pytest.raises(ValueError):
        misplaced_table(table)


def test_a_junction_of_two_roads_counts_for_both():
    table = pd.DataFrame({"road_1": [4, 4, -1, 6], "road_2": [0, 5, -1, 6], "severity": [1, 3, 3, 2], "accident_type": [1, 2, 2, 2], "x": 1.0, "y": 1.0, "locality_code": 0})
    roads = count_roads(table).set_index("road")
    assert roads["accidents"].to_dict() == {4: 2, 5: 1, 6: 1}
    assert roads.loc[4, "fatal"] == 1 and roads.loc[4, "fatal_percent"] == 50
