"""Load the California Department of Insurance (CDI) workbook.

The workbook shows one pivot table. The 197,290 records behind it sit in the pivot cache, so this
module reads the cache directly and checks it against the totals the sheet displays.
"""
import io
import warnings
import xml.etree.ElementTree as ET
import zipfile

import pandas as pd

NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
POLICY_TYPES = ["HO", "DO", "DT"]  # homeowners and dwelling policies
CAT_LOSSES = ["Cat CovA Fire Losses", "Cat CovC Fire Losses", "Cat CovA Smoke Losses", "Cat CovC Smoke Losses"]
TEXT = ["Source", "Calendar Year", "Policy Type", "ZIP Code", "County"]

# Output name -> (pivot cache field, column on the published sheet)
MEASURES = {
    "premium": ("Earned Prem", "B"),
    "exposure": ("Earned Exp", "C"),
    "nonCatCovAFireLoss": ("NonCat CovA Fire Losses", "N"),
    "nonCatCovASmokeLoss": ("NonCat CovA Smoke Losses", "P"),
    "nonCatCovCFireLoss": ("NonCat CovC Fire Losses", "R"),
    "nonCatCovCSmokeLoss": ("NonCat CovC Smoke Losses", "T"),
    "catCovAFireLoss": ("Cat CovA Fire Losses", "V"),
    "catCovASmokeLoss": ("Cat CovA Smoke Losses", "X"),
    "catCovCFireLoss": ("Cat CovC Fire Losses", "Z"),
    "catCovCSmokeLoss": ("Cat CovC Smoke Losses", "AB"),
}


def read_records(path):
    """Return every record behind the workbook's pivot table, with numbers parsed."""
    book = zipfile.ZipFile(path)
    definition = ET.fromstring(book.read("xl/pivotCache/pivotCacheDefinition1.xml"))
    names, shared = [], []
    for field in definition.find(NS + "cacheFields"):
        names.append(field.get("name").strip())
        items = field.find(NS + "sharedItems")
        shared.append([i.get("v") for i in items] if items is not None else [])
    rows = []
    for _, el in ET.iterparse(io.BytesIO(book.read("xl/pivotCache/pivotCacheRecords1.xml"))):
        if el.tag == NS + "r":
            rows.append([shared[i][int(c.get("v"))] if c.tag == NS + "x" else c.get("v") for i, c in enumerate(el)])
            el.clear()
    df = pd.DataFrame(rows, columns=names)
    for col in df.columns.difference(TEXT):
        df[col] = pd.to_numeric(df[col])
    df["year"] = 2000 + df["Calendar Year"].astype(int)
    df["ZIP Code"] = df["ZIP Code"].astype(str).str.strip()
    df["County"] = df["County"].str.strip()
    return df


def published_totals(path):
    """Read the totals that the state prints on the sheet, by year and in total."""
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        import openpyxl
        sheet = openpyxl.load_workbook(path, data_only=True)["Report"]
    out = {}
    for r in range(10, 17):
        label = str(sheet[f"A{r}"].value)
        key = label if label == "Grand Total" else f"20{label}"
        out[key] = {name: int(float(sheet[f"{col}{r}"].value)) for name, (_, col) in MEASURES.items()}
    return out


def computed_totals(records):
    """Add up the same measures from the loaded records. The sheet covers every policy type."""
    rows = records[records.Source == "All Companies"]
    cols = {field: name for name, (field, _) in MEASURES.items()}
    by_year = rows.groupby("year")[list(cols)].sum().rename(columns=cols)
    out = {str(y): {k: int(round(v)) for k, v in r.items()} for y, r in by_year.iterrows()}
    out["Grand Total"] = {name: sum(v[name] for v in out.values()) for name in MEASURES}
    return out


def homeowner_rows(records):
    """Homeowners and dwelling policies, with insured value and catastrophe loss added."""
    rows = records[records["Policy Type"].isin(POLICY_TYPES) & (records.Source == "All Companies")].copy()
    rows["insuredValue"] = (rows["Avg Cov A"].fillna(0) + rows["Avg Cov C"].fillna(0)) * rows["Earned Exp"]
    rows["catLoss"] = rows[CAT_LOSSES].sum(axis=1)
    return rows


def insurer_fire_score(records, year):
    """Insurers' average fire score by ZIP, from 0 (negligible) to 4 (extreme), weighted by policy count."""
    cols = ["Count N", "Count L", "Count M", "Count H", "Count E"]
    rows = records[records["Policy Type"].isin(POLICY_TYPES) & (records.Source == "Fire Risk Scores")
                   & (records.year == year)]
    counts = rows.groupby("ZIP Code")[cols].sum()
    return (counts * [0, 1, 2, 3, 4]).sum(axis=1) / counts.sum(axis=1)
