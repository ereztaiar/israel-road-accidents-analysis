"""Layers for the map, from data.gov.il: police regions, numbered roads, junction names and the biggest cities."""
import heapq
import json
from collections import defaultdict
from itertools import combinations
from pathlib import Path

import numpy as np
import pandas as pd
import requests
import shapely
from pyproj import Transformer

from common.download import fetch_all, write_csv

SOURCES = Path("config/sources.json")
RAW_DIR = Path("data/raw")
# Latitude and longitude of the center of each city, copied from the police_crimes project (data/cities.csv).
# חריש was added by hand: that file has only "קציר-חריש", which is 6 km away, so this is the middle of its accidents.
CITY_LOCATIONS = Path("config/city_locations.csv")
# Smaller cities to show next to the biggest ones, spelled as in the population file.
EXTRA_CITIES = ["אילת", "נהריה", "קרית שמונה", "צפת", "טבריה", "דימונה", "עפולה", "בית שאן", "ערד", "חריש"]
UNKNOWN = "לא ידוע"

# Israeli grid (meters), used by the accidents and all the layers -> longitude and latitude.
TO_WGS84 = Transformer.from_crs(2039, 4326, always_xy=True)

# The current boundaries have a region (אייל) that was split off during 2026. Its stations go back to
# the region they belonged to, so 2020-2024 is shown with the regions from before the split.
FORMER_REGION = {
    "תחנת טייבה": "שרון", "תחנת טירה": "שרון", "תחנת כפר קאסם": "שרון", "תחנת ראש העין": "שרון",
    "תחנת מודיעין": "שפלה",
}
SPLIT_REGION = "אייל"


def download_layers(force=False, get=requests.get):
    for name, source in json.loads(SOURCES.read_text(encoding="utf-8"))["map_layers"].items():
        path = RAW_DIR / source["file"]
        if path.exists() and not force:
            print(f"exists      {path}")
            continue
        if "datastore_search" in source["url"]:  # a table, not a file
            columns, records = fetch_all(source["url"], get)
            write_csv(path, columns, records)
            print(f"downloaded  {path}  {len(records):,} rows")
            continue
        response = get(source["url"], headers={"User-Agent": "datagov-external-client"}, timeout=300)
        response.raise_for_status()
        if not response.content.startswith(b"PK"):
            raise ValueError(f"{name}: {source['url']} did not return a zip file")
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_suffix(".part")
        tmp.write_bytes(response.content)
        tmp.replace(path)
        print(f"downloaded  {path}  {len(response.content):,} bytes")


def read_layer(dataset, layer=None):
    """Read one layer into a DataFrame with a geometry column (Israeli grid)."""
    import pyogrio

    meta, _, geometry, fields = pyogrio.raw.read(f"/vsizip/{(RAW_DIR / dataset).as_posix()}", layer=layer)
    if meta["crs"] != "EPSG:2039":
        raise ValueError(f"{dataset}: expected the Israeli grid (EPSG:2039), got {meta['crs']}")
    return pd.DataFrame(dict(zip(meta["fields"], fields))).assign(geometry=shapely.force_2d(shapely.from_wkb(geometry)))


def merge_regions(stations):
    """Join station areas into regions, undoing the 2026 split. One row per region."""
    region = stations["MerhavName"].str.strip()
    split = region == SPLIT_REGION
    region = region.mask(split, stations["TahanaName"].str.strip().map(FORMER_REGION))
    if region.isna().any():
        raise ValueError(f"no former region for: {stations.loc[region.isna(), 'TahanaName'].tolist()}. Update FORMER_REGION.")
    # The file's own district layer spells Tel Aviv out.
    district = stations["MahozName"].str.strip().replace({'ת"א': "תל אביב"})
    table = pd.DataFrame({"police_region": region, "police_district": district, "geometry": shapely.make_valid(stations["geometry"])})
    return table.groupby("police_region").agg(
        police_district=("police_district", "first"), geometry=("geometry", lambda shapes: shapely.union_all(list(shapes)))
    ).reset_index()


def read_regions():
    return merge_regions(read_layer("policestationboundaries.gdb.zip/PoliceStationBoundaries.gdb", "PoliceStationBoundaries"))


def read_roads():
    """Numbered roads, without ramps and service roads: number, road_class and geometry."""
    roads = read_layer("roadnumbers.zip/ROADNUMBERS.shp")
    roads = roads[roads["LINKTYPE"] == "דרך ממוספרת"]
    return roads.rename(columns={"ROADNUMBER": "number", "ROADCLASS": "road_class"})[["number", "road_class", "geometry"]].reset_index(drop=True)


def read_junction_names():
    names = read_layer("zmt_names.zip/ZMT_NAMES.shp")
    return names.rename(columns={"HEBREW": "name"})[["name", "geometry"]]


def read_cities(count=15, extra=EXTRA_CITIES):
    """The biggest cities by number of residents, and the `extra` ones: name, population, longitude, latitude, x and y."""
    population = pd.read_csv(RAW_DIR / "population.csv")
    # Code 0 is people with no registered city.
    population = population[population["סמל_ישוב"] > 0].sort_values("סהכ", ascending=False)
    names = population["שם_ישוב"].str.strip()
    missing = set(extra) - set(names)
    if missing:
        raise ValueError(f"not in the population file: {sorted(missing)}")
    chosen = names.isin(extra) | names.isin(names.head(count))
    cities = pd.DataFrame({"name": names[chosen], "population": population.loc[chosen, "סהכ"]}).merge(
        pd.read_csv(CITY_LOCATIONS).rename(columns={"City": "name", "Latitude": "latitude", "Longitude": "longitude"}),
        on="name", how="left", validate="one_to_one")
    if cities["latitude"].isna().any():
        raise ValueError(f"no location in {CITY_LOCATIONS} for: {cities.loc[cities['latitude'].isna(), 'name'].tolist()}")
    cities["x"], cities["y"] = TO_WGS84.transform(cities["longitude"].to_numpy(), cities["latitude"].to_numpy(), direction="INVERSE")
    return cities


def read_road_network():
    """Numbered roads and the ramps that join them: number (0 for a ramp) and geometry."""
    roads = read_layer("roadnumbers.zip/ROADNUMBERS.shp")
    roads = roads[roads["LINKTYPE"].isin(["דרך ממוספרת", "רמפה"])]
    return roads.rename(columns={"ROADNUMBER": "number"})[["number", "geometry"]].reset_index(drop=True)


def find_routes(cities, roads, snap=20):
    """Shortest way by road, in distance, between every two cities.

    Returns (pairs, routes): the length of each way, and the roads that are part of at least one of them.
    A way starts at the road point nearest to the center of the city. Roads are joined wherever they meet or
    cross, and ends up to about `snap` meters apart count as meeting.
    """
    lines, line_road = shapely.get_parts(roads["geometry"].to_numpy(), return_index=True)
    pieces = shapely.get_parts(shapely.node(shapely.multilinestrings(lines)))
    length = shapely.length(pieces)
    _, nearest = shapely.STRtree(lines).query_nearest(shapely.line_interpolate_point(pieces, 0.5, normalized=True), all_matches=False)
    number = roads["number"].to_numpy()[line_road[nearest]]

    links = defaultdict(list)
    for i, piece in enumerate(pieces):
        ends = shapely.get_coordinates(piece)[[0, -1]]
        a, b = (tuple(end) for end in np.round(ends / snap).astype(int).tolist())
        links[a].append((b, i))
        links[b].append((a, i))

    # Only the largest connected part of the network, so every city can reach the others.
    unseen, network = set(links), set()
    while unseen:
        part, todo = set(), [next(iter(unseen))]
        while todo:
            node = todo.pop()
            if node not in part:
                part.add(node)
                todo += [other for other, _ in links[node]]
        unseen -= part
        network = max(network, part, key=len)
    nodes = sorted(network)
    spots = np.array(nodes) * snap
    start = [nodes[np.hypot(spots[:, 0] - x, spots[:, 1] - y).argmin()] for x, y in zip(cities["x"], cities["y"])]

    def ways_from(source):
        distance, back, queue = {source: 0.0}, {}, [(0.0, source)]
        while queue:
            so_far, node = heapq.heappop(queue)
            if so_far > distance[node]:
                continue
            for other, i in links[node]:
                total = so_far + length[i]
                if total < distance.get(other, np.inf):
                    distance[other], back[other] = total, (node, i)
                    heapq.heappush(queue, (total, other))
        return distance, back

    ways = [ways_from(node) for node in start]
    used, pairs = set(), []
    for a, b in combinations(range(len(start)), 2):
        distance, back = ways[a]
        node, on_way = start[b], []
        while node != start[a]:
            node, i = back[node]
            on_way.append(i)
        used.update(on_way)
        by_road = pd.Series(length[on_way], index=number[on_way]).groupby(level=0).sum().sort_values(ascending=False)
        pairs.append({
            "from": cities["name"].iloc[a], "to": cities["name"].iloc[b], "km": round(distance[start[b]] / 1000, 1),
            "main_roads": ", ".join(str(road) for road in by_road.index if road > 0 and by_road[road] >= 1000),
        })
    used = sorted(used)
    routes = pd.DataFrame({"number": number[used], "geometry": pieces[used]}).groupby("number")["geometry"].agg(
        lambda shapes: shapely.line_merge(shapely.multilinestrings(list(shapes)))).reset_index()
    return pd.DataFrame(pairs), routes


def find_area(x, y, geometry):
    """Position in `geometry` of the area holding each point, or -1. A point on a shared border gets the first."""
    x, y = np.asarray(x, dtype=float), np.asarray(y, dtype=float)
    known = np.flatnonzero(~np.isnan(x) & ~np.isnan(y))
    point, area = shapely.STRtree(list(geometry)).query(shapely.points(x[known], y[known]), predicate="intersects")
    found = np.full(len(x), len(geometry))
    np.minimum.at(found, known[point], area)
    return np.where(found == len(geometry), -1, found)


def add_regions(df, regions):
    """Add latitude, longitude and the police region and district at each accident's location."""
    longitude, latitude = TO_WGS84.transform(df["x"].to_numpy(), df["y"].to_numpy())
    df = df.assign(latitude=latitude, longitude=longitude).replace({"latitude": np.inf, "longitude": np.inf}, np.nan)
    index = find_area(df["x"], df["y"], regions["geometry"])
    for column in ("police_region", "police_district"):
        df[column] = np.where(index >= 0, regions[column].to_numpy()[index], UNKNOWN)
    return df


def on_map(df, max_distance=12_000):
    """The accidents whose location can be trusted.

    Leaves out those without a location, and those recorded more than `max_distance` meters from the middle of the
    accidents of their own city. In the 2020-2024 files these are 31 accidents at 11 spots, such as six in Eilat with the
    coordinates of a junction in Yehud. The city, the district and the police unit agree with each other there, so it is
    the coordinates that are wrong. The biggest cities reach about 11 km from the middle.
    """
    df = df[df["x"].notna()]
    middle = df.groupby("locality_code")[["x", "y"]].transform("median")
    distance = np.hypot(df["x"] - middle["x"], df["y"] - middle["y"])
    return df[(df["locality_code"] <= 0) | (distance <= max_distance)]  # 0 = outside localities


def list_misplaced(df):
    """One row per wrong location: locality_code, near (the locality of the closest accident that is on the map) and months.

    months are texts such as 2020-09, one per accident. Most accidents first.
    """
    good = on_map(df)
    wrong = df[df["x"].notna() & ~df.index.isin(good.index)]
    cities = good[good["locality_code"] > 0]
    rows = []
    for (code, x, y), group in wrong.groupby(["locality_code", "x", "y"]):
        near = cities["locality_code"].loc[np.hypot(cities["x"] - x, cities["y"] - y).idxmin()]
        months = sorted(f"{year}-{month:02}" for year, month in zip(group["year"], group["month"]))
        rows.append({"locality_code": int(code), "near": int(near), "months": months})
    return sorted(rows, key=lambda row: (-len(row["months"]), row["months"]))


def find_junctions(df, names, max_distance=100, same_junction=500):
    """One row per spot with accidents at a junction: x, y, name, junction, junction_x and junction_y.

    Accidents at one junction usually share the same x and y. The name is the official one when there is a named
    junction within `max_distance` meters. The rest are described by their road numbers, or as a city junction.

    Some named junctions are recorded at a few spots. Spots with the same official name are one junction if the named
    points are within `same_junction` meters, because far places can share a name. `junction` is its number, from 0,
    and junction_x and junction_y are its spot with the most accidents.
    """
    df = on_map(df)
    at_junction = df[df["road_type"].isin([1, 3]) & (df["location_accuracy"] == 1)]
    junctions = at_junction.groupby(["x", "y"]).agg(
        road_1=("road_1", "max"), road_2=("road_2", "max"), accidents=("x", "size")).reset_index()
    point, nearest = shapely.STRtree(list(names["geometry"])).query_nearest(
        shapely.points(junctions["x"], junctions["y"]), max_distance=max_distance, all_matches=False)
    official = pd.Series(names["name"].to_numpy()[nearest], index=point)
    roads = [
        " / ".join(str(road) for road in dict.fromkeys(pair) if road > 0)
        for pair in zip(junctions["road_1"], junctions["road_2"])
    ]
    described = pd.Series([f"צומת בכביש {r}" if r else "צומת עירוני" for r in roads])
    junctions["name"] = official.reindex(junctions.index).fillna(described)

    # Each named point stands for the first one with its name nearby. Spots without a name stay on their own.
    points = names["geometry"].to_numpy()
    first = [
        next(j for j in range(i + 1) if names["name"].iloc[j] == name and shapely.distance(points[i], points[j]) <= same_junction)
        for i, name in enumerate(names["name"])
    ]
    named = pd.Series([first[i] for i in nearest], index=point, dtype="Int64")
    key = named.reindex(junctions.index).fillna(-1 - junctions.index.to_series())
    junctions["junction"] = pd.factorize(key)[0]
    busiest = junctions.loc[junctions.groupby("junction")["accidents"].idxmax()].set_index("junction")
    junctions["junction_x"] = junctions["junction"].map(busiest["x"])
    junctions["junction_y"] = junctions["junction"].map(busiest["y"])
    return junctions[["x", "y", "name", "junction", "junction_x", "junction_y"]]


def write_geojson(table, path, geometry):
    """Save a table as GeoJSON in longitude and latitude, rounded to about a meter."""
    geometry = shapely.transform(geometry, TO_WGS84.transform, interleaved=False)
    features = [
        {"type": "Feature", "properties": properties,
         "geometry": json.loads(shapely.to_geojson(shape), parse_float=lambda number: round(float(number), 5))}
        for properties, shape in zip(table.to_dict("records"), geometry)
    ]
    Path(path).parent.mkdir(exist_ok=True)
    Path(path).write_text(json.dumps({"type": "FeatureCollection", "features": features}, ensure_ascii=False), encoding="utf-8")


def write_accidents(df, regions, junctions, path):
    """Save the accidents for the map as one list per column, which is much smaller than a list of objects.

    month counts from January of the first year. flags = severity (1-3) + 4 if a pedestrian was hit + 8 if the
    location is exact. junction is a position in the list of junctions, or -1. road and road2 are road numbers, or 0: city
    accidents have none, and only junctions of two numbered roads have the second. misplaced is how many accidents
    were left out because their location is far from their city.
    """
    recorded = df["x"].notna().sum()
    df = on_map(df)
    region = {name: i for i, name in enumerate(regions["police_region"])}
    place = dict(zip(zip(junctions["x"], junctions["y"]), junctions["junction"].tolist()))
    junctions = junctions.drop_duplicates("junction")  # their numbers follow this order
    at_junction = df["road_type"].isin([1, 3]) & (df["location_accuracy"] == 1)
    longitude, latitude = TO_WGS84.transform(junctions["junction_x"].to_numpy(), junctions["junction_y"].to_numpy())
    data = {
        "firstYear": int(df["year"].min()), "lastYear": int(df["year"].max()),
        "misplaced": int(recorded - len(df)),
        "regions": regions[["police_region", "police_district"]].to_numpy().tolist(),
        "junctions": [[name, round(lon, 5), round(lat, 5)] for name, lon, lat in zip(junctions["name"], longitude, latitude)],
        "longitude": (df["longitude"] * 1e5).round().astype(int).tolist(),
        "latitude": (df["latitude"] * 1e5).round().astype(int).tolist(),
        "month": ((df["year"] - df["year"].min()) * 12 + df["month"] - 1).tolist(),
        "flags": (df["severity"] + 4 * (df["accident_type"] == 1) + 8 * (df["location_accuracy"] == 1)).tolist(),
        "region": df["police_region"].map(region).fillna(-1).astype(int).tolist(),
        "road": df["road_1"].clip(lower=0).astype(int).tolist(),
        "road2": df["road_2"].clip(lower=0).astype(int).tolist(),
        "junction": [place[spot] if is_junction else -1 for spot, is_junction in zip(zip(df["x"], df["y"]), at_junction)],
    }
    Path(path).write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    return data
