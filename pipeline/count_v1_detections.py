"""Recount v1's satellite detections from the raw MODIS yearly files.

    python pipeline/count_v1_detections.py <folder with modis_<year>_United_States.csv>

v1 kept type 0 detections (presumed vegetation fires) inside a rectangle around California.
"""
import json
import sys
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
v1 = {r["year"]: r["californiaCount"] for r in
      json.loads((ROOT / "evidence/v1/wildfire_annual-trends.json").read_text(encoding="utf-8"))}
shown = json.loads((ROOT / "evidence/v1/wildfire_overview.json").read_text(encoding="utf-8"))["californiaEvents"]

lines = ["v1 rectangle: latitude 32.5 to 42.0, longitude -124.4 to -114.1, type 0 detections only", "",
         "year  raw file  v1 app  ratio"]
raw_total = doubled = 0
for year in range(2014, 2025):
    d = pd.read_csv(Path(sys.argv[1]) / f"modis_{year}_United_States.csv")
    n = int((d.latitude.between(32.5, 42) & d.longitude.between(-124.4, -114.1) & (d.type == 0)).sum())
    raw_total += n
    doubled += v1[year] == 2 * n
    assert v1[year] in (n, 2 * n), (year, n, v1[year])
    lines.append(f"{year}  {n:8,d}  {v1[year]:6,d}  {v1[year] / n:.1f}")
assert sum(v1.values()) == shown
lines += ["", f"Raw files: {raw_total:,} detections", f"v1 app: {shown:,} detections",
          f"Years counted twice: {doubled} of 11", f"Overstatement: {shown / raw_total - 1:.0%}"]
text = "\n".join(lines) + "\n"
(ROOT / "evidence" / "RESULTS_14_v1_count.txt").write_text(text, encoding="utf-8", newline="\n")
print(text)
