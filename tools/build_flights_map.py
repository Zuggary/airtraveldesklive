#!/usr/bin/env python3
"""Build flights/art/world.svg (land outline for the /flights route map) from Natural Earth land (public domain).
Usage: python3 tools/build_flights_map.py <ne_10m_land.geojson>. Equirectangular, lon -180..180, lat -56..76, 1000 px wide."""
import json, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
W, LAT0, LAT1 = 1000, 76.0, -56.0
H = round(W * (LAT0 - LAT1) / 360)
def xy(lon, lat):
    return (lon + 180) / 360 * W, (LAT0 - lat) / (LAT0 - LAT1) * H
def ring(pts):
    out, last = [], None
    for lon, lat, *_ in pts:
        if lat < LAT1 - 2:
            continue
        x, y = xy(lon, lat)
        p = (round(x), round(y))
        if last is None or abs(p[0] - last[0]) + abs(p[1] - last[1]) >= 3:
            out.append(p); last = p
    if len(out) < 4:
        return ""
    xs = [p[0] for p in out]; ys = [p[1] for p in out]
    if (max(xs) - min(xs)) * (max(ys) - min(ys)) < 6:
        return ""
    def f(v): return ("%g" % v)
    return "M" + "L".join(f(x) + " " + f(y) for x, y in out) + "Z"
g = json.load(open(sys.argv[1]))
paths = []
for feat in g["features"]:
    geom = feat["geometry"]
    polys = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
    for poly in polys:
        d = ring(poly[0])
        if d:
            paths.append(d)
svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}"><path fill="#2b3a4b" d="{"".join(paths)}"/></svg>\n'
(ROOT / "flights/art").mkdir(exist_ok=True)
(ROOT / "flights/art/world.svg").write_text(svg, encoding="utf-8")
print("world.svg", W, "x", H, len(svg), "bytes")
