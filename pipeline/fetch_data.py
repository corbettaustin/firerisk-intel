"""Download the four public files that the pipeline reads: python pipeline/fetch_data.py raw

The folder needs about 120 MB. Files that are already there are kept.
"""
import json
import sys
import urllib.parse
import urllib.request
from pathlib import Path

FILES = {
    "cdi_loss.xlsx": "https://www.insurance.ca.gov/01-consumers/200-wrr/upload/Residential-Property-Coverage-Amounts-Wildfire-Risk-and-Losses.xlsx",
    "zt.txt": "https://www2.census.gov/geo/docs/maps-data/data/rel2020/zcta520/tab20_zcta520_tract20_natl.txt",
    "z.zip": "https://www2.census.gov/geo/tiger/GENZ2020/shp/cb_2020_us_zcta520_500k.zip",
}
FEMA = "https://services.arcgis.com/XG15cJAlne2vxtgt/arcgis/rest/services/National_Risk_Index_Census_Tracts/FeatureServer/0/query"
FIELDS = "TRACTFIPS,COUNTY,BUILDVALUE,WFIR_AFREQ,WFIR_EXPB,WFIR_HLRB,WFIR_EALB,NRI_VER"
PAGE = 2000


def get(url):
    request = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (firerisk-intel data download)"})
    return urllib.request.urlopen(request, timeout=300)


def fema_pages():
    """FEMA serves at most 2,000 tracts at a time."""
    start = 0
    while True:
        query = {"where": "STATEABBRV='CA'", "outFields": FIELDS, "returnGeometry": "false", "orderByFields": "OBJECTID",
                 "resultOffset": start, "resultRecordCount": PAGE, "f": "json"}
        with get(f"{FEMA}?{urllib.parse.urlencode(query)}") as reply:
            page = json.load(reply)
        if "features" not in page:
            raise RuntimeError(f"FEMA's service returned an error: {page.get('error')}")
        yield start, page
        if len(page["features"]) < PAGE:
            return
        start += PAGE


def main(folder):
    folder.mkdir(parents=True, exist_ok=True)
    for name, url in FILES.items():
        path = folder / name
        if path.exists():
            print(f"{name}: already here")
            continue
        part = path.with_suffix(path.suffix + ".part")
        with get(url) as reply, part.open("wb") as out:
            while chunk := reply.read(1 << 20):
                out.write(chunk)
        part.replace(path)
        print(f"{name}: {path.stat().st_size:,} bytes")
    if not any(folder.glob("nri_tr_*.json")):
        pages = list(fema_pages())
        for start, page in pages:
            (folder / f"nri_tr_{start}.json").write_text(json.dumps(page), encoding="utf-8")
        print(f"FEMA tracts: {sum(len(p['features']) for _, p in pages):,}")


if __name__ == "__main__":
    main(Path(sys.argv[1] if len(sys.argv) > 1 else "raw"))
