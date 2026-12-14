"""Build the December 9 Boston replay from the pinned MBTA files."""

import collections
import csv
import hashlib
import io
import json
import math
import zipfile
from pathlib import Path

import duckdb

for name, expected in {
    "feed.zip": "3e8bd50f47177308431f1fee9c646ba83a81a58600976ff359522a97101eb0ef",
    "data.parquet": "057cc88708ba8b53e52c4dcf52173dfa3851e3f4a3243a60f27e265ab0790209",
}.items():
    if hashlib.sha256(Path(name).read_bytes()).hexdigest() != expected:
        raise ValueError(f"Expected the archived December 2026 input for {name}")

z = zipfile.ZipFile("feed.zip")


def table(name):
    return csv.DictReader(io.TextIOWrapper(z.open(name + ".txt"), encoding="utf-8-sig"))


def point(r, p):
    return [float(r[p + "_lon"]), float(r[p + "_lat"])]


stops = {
    r["stop_id"]: (r["stop_name"], point(r, "stop"))
    for r in table("stops")
    if r["stop_lat"] and r["stop_lon"]
}
lines = ["Red", "Orange", "Blue", "Green-B", "Green-C", "Green-D", "Green-E"]
trips = {
    r["trip_id"]: (r["shape_id"], r["trip_headsign"], r["route_id"])
    for r in table("trips")
    if r["route_id"] in lines
}
ids = {v[0] for v in trips.values()}
shapes = collections.defaultdict(list)
for r in table("shapes"):
    if r["shape_id"] in ids:
        shapes[r["shape_id"]].append((int(r["shape_pt_sequence"]), point(r, "shape_pt")))
paths = {k: [p for _, p in sorted(v)] for k, v in shapes.items()}
start = 7 * 3600 + 1800
end = 9 * 3600


def distance(a, b):
    return math.hypot((a[0] - b[0]) * 0.74, a[1] - b[1]) * 111000


def idx(path, stop):
    return min(range(len(path)), key=lambda i: distance(path[i], stop))


# A movement timestamp belongs to the trip into that station. Only pair
# adjacent stops when the preceding station has an observed arrival.
events = collections.defaultdict(list)
q = duckdb.sql(
    """select trip_id, vehicle_id, vehicle_label, stop_id, stop_sequence,
          move_timestamp-1796792400, stop_timestamp-1796792400, scheduled_arrival_time
       from 'data.parquet'
       where stop_timestamp-1796792400 between 24000 and 36000
       order by trip_id, vehicle_id, stop_sequence"""
)
for tid, vid, label, sid, seq, move, arr, sched in q.fetchall():
    if tid in trips and sid in stops and arr is not None and sched is not None:
        events[(tid, vid, label)].append((sid, move, arr, sched))
runs = []
stations = {}
used = set()
for (tid, vid, label), ev in events.items():
    if ev[-1][2] < start or ev[0][2] > end:
        continue
    shape, dest, line = trips[tid]
    path = paths[shape]
    segments = []
    for a, b in zip(ev, ev[1:]):
        sid, _, at, plan = a
        nextid, leave, arrive, _ = b
        if (
            leave is None
            or not at <= leave < arrive
            or arrive - at > 1200
            or arrive < start
            or at > end
        ):
            continue
        n, p = stops[sid]
        nn, np = stops[nextid]
        lo = idx(path, p)
        hi = idx(path, np)
        if lo >= hi or max(distance(path[lo], p), distance(path[hi], np)) > 150:
            continue
        stations[sid] = [n, p]
        stations[nextid] = [nn, np]
        segments.append(
            dict(
                fromId=sid,
                toId=nextid,
                at=at,
                leave=leave,
                arrive=arrive,
                scheduled=plan,
                lo=lo,
                hi=hi,
            )
        )
    if segments:
        runs.append(
            dict(
                id=tid + "-" + vid,
                label=label or vid,
                destination=dest,
                line=line,
                shape=shape,
                segments=segments,
            )
        )
        used.add(shape)
with open("replay.json", "w") as output:
    json.dump(
        dict(
            start=start,
            end=end,
            stations=stations,
            paths={k: paths[k] for k in sorted(used)},
            runs=runs,
        ),
        output,
        separators=(",", ":"),
    )
