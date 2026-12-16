"""Turn FEMA tract losses into ZIP code bands. The rules were fixed before the build."""
import numpy as np
import pandas as pd

CUTS = [0, 0.25, 0.50, 0.75, 0.90, 1]
LABELS = [1, 2, 3, 4, 5]


def join_tracts(rel, tracts):
    """Give each ZIP its share of each tract's loss and building value, by land area."""
    m = rel.merge(tracts, on="tract")
    share = m.part_area / m.tract_area.replace(0, np.nan)
    m["e"] = m.eal.fillna(0) * share
    m["b"] = m.building_value * share
    return m


def roll_up(rel, tracts):
    m = join_tracts(rel, tracts)
    z = m.groupby("zip")[["e", "b"]].sum()
    z = z[z.b > 0].copy()
    z["rate"] = z.e / z.b
    return z


def published(rate):
    """Loss per $1,000 of building value, to six significant digits. Every rank uses these digits, so ties stay ties."""
    return float(f"{rate * 1000:.6g}")


def percentile(rates):
    return rates.rank(pct=True, method="average")


def share_below(rates):
    """Share of ZIPs with a strictly lower rate, rounded down to four decimals. Ties never count as lower."""
    below = np.searchsorted(np.sort(rates.values), rates.values, side="left")
    return pd.Series(below * 10000 // len(rates) / 10000, index=rates.index)


def assign_bands(rates):
    return pd.cut(percentile(rates), CUTS, labels=LABELS, include_lowest=True).astype(int)


def weighted_quantile(values, weights, q):
    order = np.argsort(values, kind="stable")
    share = np.cumsum(weights[order]) / weights.sum()
    return values[order][min(np.searchsorted(share, q), len(values) - 1)]


def tract_spread(rel, tracts, zips):
    """10th and 90th percentile tract rate inside each ZIP, weighted by building value."""
    m = join_tracts(rel, tracts)
    m = m[(m.b > 0) & m.zip.isin(zips)]
    rate = m.e / m.b
    out = {}
    for z, idx in m.groupby("zip").indices.items():
        r, w = rate.values[idx], m.b.values[idx]
        out[z] = (weighted_quantile(r, w, 0.10), weighted_quantile(r, w, 0.90))
    return pd.DataFrame.from_dict(out, orient="index", columns=["low", "high"])


def band_of(values, scored_rates):
    """Band that a tract rate would get if it were a ZIP."""
    edges = np.sort(scored_rates.values)
    below, upto = (np.searchsorted(edges, values, side=s) for s in ("left", "right"))
    # A tie takes the average rank, as in percentile().
    pct = np.where(upto > below, (below + 1 + upto) / 2, upto) / len(edges)
    return pd.cut(pct, CUTS, labels=LABELS, include_lowest=True).astype(int)


def action_for(band, band_high):
    if band is None:
        return "Can't score, refer"
    if band >= 4:
        return "Refer"
    if band == 3 or band_high >= 4:
        return "Check"
    return "Standard"


def gini(score, loss, insured):
    """Ranking quality: 0 is random, 1 is close to perfect."""
    o = np.argsort(score, kind="stable")
    x = np.r_[0, np.cumsum(insured[o])] / insured.sum()
    y = np.r_[0, np.cumsum(loss[o])] / loss.sum()
    return 1 - 2 * np.trapezoid(y, x)
