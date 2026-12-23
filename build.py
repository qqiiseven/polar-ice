"""Build the offline atlas. Numerical summaries come from the producers' tables.
The 25 km grid is for drawing, never for estimating the published extent."""

import base64
import csv
import hashlib
import io
import json
import os
import statistics as st
import struct
import zipfile

from openpyxl import load_workbook
from PIL import Image, ImageChops, ImageDraw, ImageFilter

from fetch import MISSING_MONTHS, ROOT, raster_name

years = list(range(1979, 2026))


def avg(values):
    return round(st.mean(values), 3)


def read(k):
    with (ROOT / k).open(encoding="utf-8-sig") as f:
        return list(csv.DictReader(f, skipinitialspace=True))


sep = {
    int(r["year"]): float(r["extent"])
    for r in read("sep.csv")
    if int(r["year"]) in years
}
assert sorted(sep) == years
# Keep the same 365 calendar positions in every year. No interpolation of missing values.
sheet = load_workbook(ROOT / "daily.xlsx", read_only=True, data_only=True)[
    "Hudson-Extent-km^2"
]
head, *table = list(sheet.values)
assert len(table) == 366 and table[59][1] == 29
table.pop(59)
maximum = max(
    v for r in table for v in [r[head.index(y)] for y in years] if v is not None
)
daily = {
    y: [
        None
        if row[head.index(y)] is None
        else round(row[head.index(y)] / maximum * 100, 5)
        for row in table
    ]
    for y in years
}
assert [y for y in years if None in daily[y]] == [1987, 1988]


def icecount(y, t):
    return sum(x < t for x in daily[y]) if None not in daily[y] else None


# Published Fig. 4: region 42 western, 41 southern. Group annual ensemble values by global anomaly.
models = read("mean.csv")
scenario = {}
for region in [42, 41]:
    series = []
    for target in [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4]:
        g = [
            r
            for r in models
            if int(float(r["Region"])) == region
            and target - 0.25 <= float(r["taglobal"]) < target + 0.25
        ]
        series.append(
            [target, len(g)]
            + [
                avg(float(r[k]) for r in g)
                for k in ["IFP-BC", "IFP-WM", "LRD-BC", "FAD-BC"]
            ]
        )
    scenario[region] = series
print("winter maximum", maximum, "scenario", scenario)
print(
    "Sep means",
    avg(list(sep.values())[:10]),
    avg(list(sep.values())[-10:]),
    "min",
    min(sep, key=sep.get),
)
print(
    "OLS per decade",
    sum((y - 2002) * sep[y] for y in years) / sum((y - 2002) ** 2 for y in years) * 10,
)
for t in [20, 30, 40]:
    print("threshold", t)
    for start in [1989, 2016]:
        vals = [icecount(y, t) for y in range(start, start + 10)]
        print(start, vals, avg(vals))
print("low ice by year", [(y, icecount(y, 30)) for y in years])


# Encode ice pixels as row-major runs, preserving the original grid.
def runs(im):
    import itertools

    result = []
    idx = 0
    for val, g in itertools.groupby(im.tobytes()):
        count = len(list(g))
        if val == 1:
            result.extend([idx, count])
        idx += count
    return result


ice = []
for y in years:
    with Image.open(ROOT / f"{y}.tif") as im:
        assert im.size == (304, 448) and im.tag_v2[33922][3:5] == (
            -3850000.0,
            5850000.0,
        )
        assert set(im.tobytes()) <= {0, 1, 253, 254}
        ice.append(runs(im))


def bay_maps():
    """Include James Bay, the northern shore and the context on wide screens."""
    # Water pixels in the monthly view sample columns 46–143 and rows 266–418.
    # Keep a margin and align each packed row to a whole number of bytes.
    left, top, width, height = 42, 264, 104, 156
    frames = []
    for year in years:
        row = []
        for month in range(1, 13):
            if (year, month) in MISSING_MONTHS:
                row.append(None)
                continue
            with Image.open(ROOT / raster_name(year, month)) as im:
                assert im.size == (304, 448)
                assert im.tag_v2[33922][3:5] == (-3850000.0, 5850000.0)
                assert im.tag_v2[33550][:2] == (25000.0, 25000.0)
                crop = im.crop((left, top, left + width, top + height))
                assert set(crop.tobytes()) <= {0, 1, 253, 254}
                mask = crop.point(lambda value: 255 if value == 1 else 0, "1")
                row.append(base64.b64encode(mask.tobytes()).decode("ascii"))
        frames.append(row)
    return dict(left=left, top=top, width=width, height=height, frames=frames)


# Natural Earth 1:50m land polygons in equirectangular coordinates for the globe.
def land():
    with zipfile.ZipFile(ROOT / "land.zip") as z:
        shp = z.read("ne_50m_land.shp")
    pos = 100
    im = Image.new("L", (4320, 2160))
    draw = ImageDraw.Draw(im)
    while pos < len(shp):
        size = struct.unpack_from(">i", shp, pos + 4)[0] * 2
        rec = shp[pos + 8 : pos + 8 + size]
        pos += 8 + size
        if struct.unpack_from("<i", rec)[0] != 5:
            continue
        n, m = struct.unpack_from("<ii", rec, 36)
        parts = list(struct.unpack_from(f"<{n}i", rec, 44)) + [m]
        pts = list(struct.iter_unpack("<dd", rec[44 + 4 * n : 44 + 4 * n + 16 * m]))
        for left, right in zip(parts, parts[1:]):
            ring = pts[left:right]
            if len(ring) < 3:
                continue
            area = sum(u * y - v * x for (u, v), (x, y) in zip(ring, ring[1:]))
            draw.polygon(
                [((x + 180) * 12, (90 - y) * 12) for x, y in ring],
                fill=255 if area < 0 else 0,
            )
    out = io.BytesIO()
    im.save(out, format="PNG", optimize=True)
    return im, "data:image/png;base64," + base64.b64encode(out.getvalue()).decode()


def terrain_texture(coast):
    """Texture for lighting only. Neither relief nor coastal tint is sea ice data."""
    with zipfile.ZipFile(ROOT / "relief.zip") as z:
        with Image.open(io.BytesIO(z.read("SR_50M.tif"))) as source:
            assert source.mode == "L" and source.size == (10800, 5400)
            # Natural Earth SR uses neutral grey 206 for unshaded terrain.
            hills = source.resize(coast.size, Image.Resampling.LANCZOS)
    hills = hills.point(lambda p: 128 + 2.7 * (p - 206))
    # Fade seawater toward the coastline; this is decorative, not bathymetry.
    gradients = [coast.filter(ImageFilter.GaussianBlur(r)) for r in (2, 12, 56)]
    tint = ImageChops.blend(ImageChops.blend(*gradients[:2], 0.57), gradients[2], 0.38)
    water = tint.point(lambda p: min(235, 50 + p))
    texture = Image.composite(hills, water, coast)
    out = io.BytesIO()
    texture.save(out, format="WEBP", quality=78, method=5)
    return "data:image/webp;base64," + base64.b64encode(out.getvalue()).decode()


coast, land_uri = land()


surveys = json.loads(os.getenv("SURVEYS") or (ROOT / "surveys.json").read_text())
assert all(
    len(surveys[k]) == 3 and all(0 < lo < v < hi for _, v, lo, hi in surveys[k])
    for k in ["42", "41"]
)
payload = dict(
    surveys=surveys,
    years=years,
    extent=[sep[y] for y in years],
    daily=daily,
    peak=maximum,
    ice=ice,
    bay=bay_maps(),
    land=land_uri,
    relief=terrain_texture(coast),
    scenario=scenario,
)
dest = ROOT.parent / "site/polar.js"
dest.write_text("window.POLAR=" + json.dumps(payload, separators=(",", ":")) + ";\n")
print("bundle", dest.stat().st_size, hashlib.sha256(dest.read_bytes()).hexdigest())
print(
    "series hash",
    hashlib.sha256(
        json.dumps(
            [payload[k] for k in ("extent", "daily", "ice", "scenario", "surveys")],
            separators=(",", ":"),
        ).encode()
    ).hexdigest(),
)
