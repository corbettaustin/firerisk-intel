"""Build every data file the app reads.

    python pipeline/build.py --raw <folder with the raw files>

The raw files aren't in the repo. README.md lists the download links.
"""
import argparse
import json
from pathlib import Path

import pandas as pd

from . import cdi, evidence, portfolio, score, shapes
from .reasons import build_reasons, short_reason
from .sources import FIELD_SOURCES

ROOT = Path(__file__).resolve().parents[2]
VERSION = "2.0.1"
SCORED_ON = "2026-12-16"
YEARS = range(2018, 2024)
EXPECTED = {"insured": 2105, "scored": 1765, "cantScore": 340}


def read_relationship(raw):
    r = pd.read_csv(raw / "zt.txt", sep="|", dtype=str, encoding="utf-8-sig")
    r = r[r.GEOID_TRACT_20.str.startswith("06") & r.GEOID_ZCTA5_20.notna()]
    return pd.DataFrame({
        "zip": r.GEOID_ZCTA5_20, "tract": r.GEOID_TRACT_20,
        "part_area": r.AREALAND_PART.astype(float), "tract_area": r.AREALAND_TRACT_20.astype(float),
    }).reset_index(drop=True)


def read_tracts(raw):
    rows = []
    for p in sorted(raw.glob("nri_tr_*.json")):
        rows += [f["attributes"] for f in json.loads(p.read_text(encoding="utf-8"))["features"]]
    t = pd.DataFrame(rows)
    assert set(t.NRI_VER) == {"December 2025"}, "FEMA file is not the December 2025 release"
    return pd.DataFrame({"tract": t.TRACTFIPS, "eal": t.WFIR_EALB, "building_value": t.BUILDVALUE})


def published_rate(rate):
    """Loss per $1,000 of building value, to six significant digits."""
    return float(f"{rate * 1000:.6g}")


def build_frame(raw):
    """One row per ZIP with insured value, plus the homeowner records behind it."""
    records = cdi.read_records(raw / "cdi_loss.xlsx")
    home = cdi.homeowner_rows(records)
    totals = home.groupby("ZIP Code")[["insuredValue", "catLoss"]].sum()
    df = totals[totals.insuredValue > 0].copy()
    df["county"] = home.groupby("ZIP Code").County.first().where(lambda s: s != "z No County")

    rel, tracts = read_relationship(raw), read_tracts(raw)
    df["rate"] = score.roll_up(rel, tracts).rate.reindex(df.index)
    scored = df.rate.dropna()
    # Rank on the published digits. ZIPs inside one tract share a rate, and float noise would split the tie.
    df["below"] = score.share_below(scored.map(published_rate)).reindex(df.index)
    df["band"] = score.assign_bands(scored).reindex(df.index)
    spread = score.tract_spread(rel, tracts, set(scored.index)).reindex(scored.index)
    low = pd.Series(score.band_of(spread.low.values, scored), index=scored.index)
    high = pd.Series(score.band_of(spread.high.values, scored), index=scored.index)
    df["bandLow"] = pd.concat([low, df.band.dropna()], axis=1).min(axis=1).reindex(df.index)
    df["bandHigh"] = pd.concat([high, df.band.dropna()], axis=1).max(axis=1).reindex(df.index)

    df["insurerFireScore"] = cdi.insurer_fire_score(records, 2020).reindex(df.index)
    df["insurerBand"] = score.assign_bands(df.insurerFireScore.dropna()).reindex(df.index)
    df["lossRank"] = df.catLoss.rank(ascending=False, method="min")
    return records, home, df


def _int(v):
    return None if pd.isna(v) else int(v)


def to_rows(home, df):
    fields = {"insuredValue": "insuredValue", "premium": "Earned Prem", "policies": "Earned Exp", "catLoss": "catLoss"}
    yearly = home.groupby(["ZIP Code", "year"])[list(fields.values())].sum()
    rows = []
    for z, r in df.sort_index().iterrows():
        scored = not pd.isna(r.rate)
        band, high = _int(r.band), _int(r.bandHigh)
        row = {
            "zip": z,
            "county": None if pd.isna(r.county) else r.county,
            "status": "scored" if scored else "cant_score",
            "rate": published_rate(r.rate) if scored else None,
            "percentile": float(r.below) if scored else None,
            "band": band, "bandLow": _int(r.bandLow), "bandHigh": high,
            "action": score.action_for(band, high),
        }
        for out, col in fields.items():
            row[out] = {str(y): int(round(yearly[col].get((z, y), 0))) for y in YEARS}
        row["insurerFireScore"] = None if pd.isna(r.insurerFireScore) else round(float(r.insurerFireScore), 2)
        facts = {
            "status": row["status"], "band": band, "bandLow": row["bandLow"], "bandHigh": high, "below": round(r.below * 10000) // 100 if scored else None,
            "lossTotal": sum(row["catLoss"].values()), "lossRank": _int(r.lossRank),
            "insurerFireScore": row["insurerFireScore"], "insurerBand": _int(r.insurerBand),
        }
        row["mainReason"], row["reasons"] = short_reason(facts), build_reasons(facts)
        rows.append(row)
    return rows


def build_scores(raw, frame=None):
    _, home, df = frame or build_frame(raw)
    counts = {"insured": len(df), "scored": int(df.rate.notna().sum()), "cantScore": int(df.rate.isna().sum())}
    assert counts == EXPECTED, f"Counts changed, so stop and investigate: {counts}"
    cutoffs = [round(1000 * float(df.rate[df.band == k].max()), 4) for k in range(1, 5)]
    return {
        "meta": {
            "name": "FireRisk Intel ZIP code bands", "version": VERSION, "scoredOn": SCORED_ON, "counts": counts,
            "rateUnit": "FEMA expected yearly wildfire building loss per $1,000 of building value",
            "bandTopRates": cutoffs, "bandShares": ["lowest 25%", "next 25%", "next 25%", "next 15%", "top 10%"],
            "sources": FIELD_SOURCES,
        },
        "zips": to_rows(home, df),
    }


def write_json(path, obj, per_line=None):
    """Write stable JSON. Lists named in per_line get one item per line, so diffs stay readable."""
    dump = lambda v: json.dumps(v, ensure_ascii=False, separators=(",", ":"))
    if per_line is None:
        text = json.dumps(obj, ensure_ascii=False, indent=1)
    else:
        head = ",\n".join(f"{dump(k)}:{dump(v)}" for k, v in obj.items() if k != per_line)
        text = "{\n" + head + f",\n{dump(per_line)}:[\n" + ",\n".join(dump(v) for v in obj[per_line]) + "\n]}"
    path.write_text(text + "\n", encoding="utf-8", newline="\n")


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--raw", type=Path, required=True)
    raw = ap.parse_args().raw
    data = ROOT / "data"

    records, home, df = frame = build_frame(raw)
    published, loaded = cdi.published_totals(raw / "cdi_loss.xlsx"), cdi.computed_totals(records)
    assert published == loaded, "Loaded totals don't match the state's published totals"
    write_json(data / "reconciliation.json", {"published": published, "loaded": loaded, "records": len(records)})

    scores = build_scores(raw, frame)
    write_json(data / "scores_v2.json", scores, per_line="zips")
    write_json(data / "sample_portfolio.json", portfolio.sample(scores["zips"]))
    write_json(data / "zip_shapes.json", shapes.simplified(raw / "z.zip", set(df.index)), per_line="features")

    evidence.write_build_results(ROOT / "evidence" / "RESULTS_13_build.txt", home, df, scores)
    write_json(data / "evidence.json", evidence.collect(ROOT / "evidence"))
    print("Built", scores["meta"]["counts"])


if __name__ == "__main__":
    main()
