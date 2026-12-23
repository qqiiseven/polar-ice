"""Audit the visual encodings and reproduce the paper's sensitivity checks."""

import base64
import hashlib
import json
from statistics import mean, median

from PIL import Image

from fetch import MISSING_MONTHS, ROOT, raster_name

src = (ROOT.parent / "site" / "polar.js").read_text().strip()
data = json.loads(src.removeprefix("window.POLAR=").removesuffix(";"))


def fingerprint():
    numeric = [data[k] for k in ("extent", "daily", "ice", "scenario", "surveys")]
    return hashlib.sha256(
        json.dumps(numeric, separators=(",", ":")).encode()
    ).hexdigest()


print("Numeric series SHA-256", fingerprint())
assert data["years"] == list(range(1979, 2026))
for year, mask in zip(data["years"], data["ice"], strict=True):
    decoded = bytearray(304 * 448)
    for i, n in zip(mask[::2], mask[1::2], strict=True):
        decoded[i : i + n] = bytes([1]) * n
    with Image.open(ROOT / f"{year}.tif") as im:
        assert decoded == bytes(v == 1 for v in im.tobytes()), year
print("Raster masks passed exact source round-trip.")
bay = data["bay"]
left, top, w, h = (bay[k] for k in ("left", "top", "width", "height"))
for y, frames in zip(data["years"], bay["frames"], strict=True):
    assert len(frames) == 12
    for m, encoded in enumerate(frames, 1):
        assert (encoded is None) == ((y, m) in MISSING_MONTHS)
        if encoded is None:
            continue
        unpacked = Image.frombytes("1", (w, h), base64.b64decode(encoded))
        with Image.open(ROOT / raster_name(y, m)) as src:
            expected = src.crop((left, top, left + w, top + h))
            assert unpacked.convert("L").tobytes() == bytes(
                255 if cell == 1 else 0 for cell in expected.tobytes()
            ), (y, m)
print("Monthly Hudson Bay crops match all available NSIDC grids.")
daily = data["daily"]
assert all(len(row) == 365 for row in daily.values())
print("Missing", {y: v.count(None) for y, v in daily.items() if None in v})
for q in (20, 30, 40):
    counts = {
        int(y): sum(day < q for day in row)
        for y, row in daily.items()
        if None not in row
    }
    a, b = ([counts[y] for y in range(x, x + 10)] for x in (1989, 2016))
    changes = [
        mean(b[:i] + b[i + 1 :]) - mean(a[:j] + a[j + 1 :])
        for i in range(10)
        for j in range(10)
    ]
    assert len(changes) == 100
    print(
        f"{q}% means {mean(a):.1f} -> {mean(b):.1f}, change {mean(b) - mean(a):+.1f}, medians {median(a):g} -> {median(b):g}"
    )
    print(
        f"100 omission pairs {min(changes):+.1f} to {max(changes):+.1f}. Days in 2012 and 2025:",
        counts[2012],
        counts[2025],
    )
extent = data["extent"]
print(f"Sep decline {100 * (1 - mean(extent[-10:]) / mean(extent[:10])):.2f}%")
assert set(data["scenario"]) == {"41", "42"}
for region, rows in data["scenario"].items():
    assert [row[0] for row in rows] == [i / 2 for i in range(9)]
    assert all(n > 0 and b > 0 and w > 0 and x < z for t, n, b, w, x, z in rows)
    levels = {row[0]: row for row in rows}
    base, end = levels[1.5], levels[3]
    print(region, "+1.5 to +3 C, days, bias-corrected")
    for name, i in [("Duration", 2), ("Retreat", 4), ("Return", 5)]:
        print(f"{name}: {end[i] - base[i]:+.2f}")
