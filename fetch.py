"""Download public data directly from the producers. Reuse local files for offline builds."""

import concurrent.futures
import json
import os
import pathlib
import subprocess

ROOT = pathlib.Path(__file__).resolve().parent / "data"
BASE = "https://noaadata.apps.nsidc.org/NOAA/G02135/"
CAN = "https://canwin-datahub.ad.umanitoba.ca/data/dataset/66847fce-c9ca-429f-979b-effc44202997/resource/"
URLS = {
    "sep.csv": BASE + "north/monthly/data/N_09_extent_v4.0.csv",
    "daily.xlsx": BASE
    + "seaice_analysis/N_Sea_Ice_Index_Regional_Daily_Data_G02135_v4.0.xlsx",
    "mean.csv": CAN
    + "93f78046-d2bc-480f-b4c8-87ac860fc9cd/download/cmip6_biascorrected-and-weightedmean_historical-ssp585_1920-2099.csv",
    "se.csv": CAN
    + "686b471d-d0e7-467b-bbee-84bf9d7cc5e1/download/cmip6_biascorrected-and-weightedse_historical-ssp585_1920-2099.csv",
}
URLS["land.zip"] = "https://naturalearth.s3.amazonaws.com/50m_physical/ne_50m_land.zip"
URLS["relief.zip"] = "https://naturalearth.s3.amazonaws.com/50m_raster/SR_50M.zip"
MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()
# The NSIDC monthly archive omits these two months.
MISSING_MONTHS = {(1987, 12), (1988, 1)}


def raster_name(year, month):
    # Share the existing September files with the globe.
    return f"{year}.tif" if month == 9 else f"bay/{year}-{month:02}.tif"


for y in range(1979, 2026):
    for m, name in enumerate(MONTHS, 1):
        if (y, m) not in MISSING_MONTHS:
            URLS[raster_name(y, m)] = (
                BASE + f"north/monthly/geotiff/{m:02}_{name}/N_{y}{m:02}_extent_v4.0.tif"
            )


def fetch(k):
    path = ROOT / k
    if path.is_file():
        return
    part = path.with_suffix(".download")
    subprocess.run(
        [
            "curl",
            "--fail",
            "-sSL",
            "--connect-timeout",
            "12",
            "--max-time",
            "65",
            "--retry",
            "3",
            "--retry-all-errors",
            URLS[k],
            "-o",
            str(part),
        ],
        check=True,
    )
    assert part.stat().st_size > 1000, k
    part.replace(path)


if __name__ == "__main__":
    (ROOT / "bay").mkdir(parents=True, exist_ok=True)
    with concurrent.futures.ThreadPoolExecutor(5) as pool:
        list(pool.map(fetch, URLS))
    # A new clone can recover the six manually transcribed survey records from
    # the public release. Read JSON only. Never execute downloaded JavaScript.
    local = ROOT / "surveys.json"
    if not local.exists() and not os.getenv("SURVEYS"):
        raw = subprocess.check_output(
            [
                "curl",
                "-fsSL",
                "--max-time",
                "30",
                "--retry",
                "2",
                "https://qqiiseven.github.io/polar-ice/polar.js",
            ]
        ).decode()
        surveys = json.loads(
            raw.strip().removeprefix("window.POLAR=").removesuffix(";")
        )["surveys"]
        local.write_text(json.dumps(surveys, ensure_ascii=False) + "\n")
    print("Ready:", len(URLS), "files")
