"""Collect every number on the evidence page from a results file, with the line it came from."""
import re
from pathlib import Path

import pandas as pd

from . import score

PERIODS = [("2018 to 2023", range(2018, 2024)), ("2021 to 2023", range(2021, 2024))]


def band_loss_rates(home, bands, years, drop=()):
    """Catastrophe loss per $1,000 insured, by band."""
    g = home[home.year.isin(years) & ~home["ZIP Code"].isin(drop)].groupby("ZIP Code")[["insuredValue", "catLoss"]].sum()
    q = g.join(bands.rename("band"), how="inner").groupby("band")[["insuredValue", "catLoss"]].sum()
    return (1000 * q.catLoss / q.insuredValue).round(3).tolist()


def in_order(values):
    return all(a <= b for a, b in zip(values, values[1:]))


def write_build_results(path, home, df, scores, published, loaded):
    bands = df.band.dropna().astype(int)
    out = ["Results of the v2 build, written by pipeline/build.py", ""]
    c = scores["meta"]["counts"]
    out.append(f"ZIPs with insured value: {c['insured']:,} | scored: {c['scored']:,} | can't score: {c['cantScore']:,}")
    cant = df.insuredValue[df.rate.isna()].sum() / df.insuredValue.sum()
    out.append(f"Share of insured value that can't be scored: {cant:.2%}")
    pairs = [(loaded[year][k], v) for year, row in published.items() for k, v in row.items()]
    out.append(f"Loaded totals that equal the state's published totals: {sum(a == b for a, b in pairs)} of {len(pairs)}")
    out.append("")
    for name, years in PERIODS:
        rates = band_loss_rates(home, bands, years)
        out.append(f"Loss per $1,000 insured, {name}, bands 1 to 5: " + " ".join(f"${r:.3f}" for r in rates))
    out.append("")
    broken = []
    for z in df.catLoss.nlargest(10).index:
        rates = band_loss_rates(home, bands, range(2018, 2024), [z])
        ok = in_order(rates)
        broken += [] if ok else [z]
        out.append(f"Without {z} ({df.county[z]}): " + " ".join(f"${r:.3f}" for r in rates)
                   + (" | order holds" if ok else " | order breaks"))
    out.append(f"Leave-one-out test: order breaks for {len(broken)} of 10 ZIPs ({', '.join(broken)})")
    out.append("")
    total = df.catLoss.sum()
    out.append(f"Paradise (95969) band: {bands['95969']} | share of all catastrophe loss: {df.catLoss['95969'] / total:.0%}")
    by_year = home.groupby("year").catLoss.sum()
    out.append(f"Share of catastrophe loss from 2018: {by_year[2018] / by_year.sum():.0%}")
    out.append("")
    rows = pd.DataFrame(scores["zips"]).set_index("zip")
    value = df.insuredValue / df.insuredValue.sum()
    for action in ["Refer", "Check", "Standard", "Can't score, refer"]:
        hit = rows.action == action
        out.append(f"Action {action}: {hit.sum():,} ZIPs, {hit.mean():.0%} of ZIPs, "
                   f"{value[hit].sum():.0%} of insured value, {df.catLoss[hit].sum() / total:.0%} of catastrophe loss")
    look = rows.action != "Standard"
    out.append(f"Any closer look: {look.mean():.0%} of ZIPs, {value[look].sum():.0%} of insured value, "
               f"{df.catLoss[look].sum() / total:.0%} of catastrophe loss")
    out.append("")
    late = home[home.year.isin([2021, 2022, 2023])].groupby("ZIP Code")[["insuredValue", "catLoss"]].sum()
    x = df[["rate", "insurerFireScore"]].join(late[late.insuredValue > 0], how="inner").dropna()
    for name, col in [("FEMA loss rate", "rate"), ("insurers' 2020 fire score", "insurerFireScore")]:
        out.append(f"Gini check, {name} on 2021 to 2023 losses: "
                   f"{score.gini(x[col].values, x.catLoss.values, x.insuredValue.values):.2f}")
    path.write_text("\n".join(out) + "\n", encoding="utf-8", newline="\n")


class _Reader:
    def __init__(self, folder):
        self.folder, self.text = Path(folder), {}

    def __call__(self, file, pattern, *names):
        """Match one line and return its groups, each with the file and line it came from."""
        text = self.text.setdefault(file, (self.folder / file).read_text(encoding="utf-8"))
        hits = list(re.finditer(pattern, text))
        if len(hits) != 1:
            raise ValueError(f"{len(hits)} matches in {file} for {pattern}")
        m, out = hits[0], {}
        for i, name in enumerate(names, 1):
            start = text.rfind("\n", 0, m.start(i)) + 1
            end = text.find("\n", m.end(i))
            out[name] = {"v": m.group(i), "file": file, "quote": text[start:end if end >= 0 else None].strip()}
        return out


def leaves(node, path=""):
    if isinstance(node, dict):
        if set(node) == {"v", "file", "quote"}:
            yield path, node
            return
        items = node.items()
    elif isinstance(node, list):
        items = enumerate(node)
    else:
        return
    for k, v in items:
        yield from leaves(v, f"{path}/{k}")


GINI = r"Gini=(-?[\d.]+) \[(-?[\d.]+),(-?[\d.]+)\]"


def collect(folder):
    read = _Reader(folder)
    R, B, V = "RESULTS.txt", "RESULTS_13_build.txt", "RESULTS_14_v1_count.txt"
    P, S, G = "RESULTS_11_replay.txt", "RESULTS_08_satellite.txt", "RESULTS_09_growth_burns.txt"
    esc = re.escape

    def ranked(period, label, name):
        return {"name": name, **read(R, rf"(?<=TEST {period}:)[^#]*?\n  {esc(label)}\s+{GINI}", "gini", "low", "high")}

    def satellite(block, label, name):
        return {"name": name, **read(S, rf"(?<=insured losses {block}:)[^#]*?\n  {esc(label)}\s+{GINI}\s+vs FEMA ([+-][\d.]+) \[([+-][\d.]+),([+-][\d.]+)\]",
                   "gini", "low", "high", "gain", "gainLow", "gainHigh")}

    def growth(block, label, name):
        return {"name": name, **read(G, rf"(?<=insured losses {block}:)[^#]*?\n  {esc(label)}\s+Gini=(-?[\d.]+)\s+vs FEMA ([+-][\d.]+) \[([+-][\d.]+),([+-][\d.]+)\]",
                   "gini", "gain", "gainLow", "gainHigh")}

    def bands(period):
        money = r"\$([\d.]+)"
        hit = read(B, rf"Loss per \$1,000 insured, {period}, bands 1 to 5: " + " ".join([money] * 5), *"12345")
        return {"period": period, "rates": [hit[k] for k in "12345"]}

    def action(name):
        return {"action": name, **read(B, rf"Action {esc(name)}: ([\d,]+) ZIPs, (\d+%) of ZIPs, (\d+%) of insured value, (\d+%) of cat",
                                       "zips", "zipShare", "valueShare", "lossShare")}

    fema, insurers = "FEMA loss rate (Dec 2025)", "insurer avg fire score 20"
    return {
        "counts": read(B, r"insured value: ([\d,]+) \| scored: ([\d,]+) \| can't score: ([\d,]+)", "insured", "scored", "cantScore"),
        "cantScoreValue": read(B, r"can't be scored: ([\d.]+%)", "share")["share"],
        "totals": read(B, r"state's published totals: (\d+) of (\d+)", "equal", "compared"),
        "ranking": [
            {"period": "2021 to 2023", "rows": [
                ranked("2021-2023", fema, "FEMA wildfire loss rate (used in v2)"),
                ranked("2021-2023", insurers + "20", "Insurers' average fire score, 2020"),
                ranked("2021-2023", "premium rate 2018-2020", "Premium per dollar insured, 2018 to 2020"),
                ranked("2021-2023", "past cat losses 2018-2020", "Where losses happened in 2018 to 2020")]},
            {"period": "2019 to 2023", "rows": [
                ranked("2019-2023", fema, "FEMA wildfire loss rate (used in v2)"),
                ranked("2019-2023", insurers + "18", "Insurers' average fire score, 2018")]},
        ],
        "bands": [bands(p) for p, _ in PERIODS],
        "leaveOneOut": {
            **read(B, r"order breaks for (\d+) of (\d+) ZIPs \((\d+), (\d+)\)", "broken", "tested", "zipA", "zipB"),
            "rows": [{"zip": z, "rates": [h[k] for k in "12345"]} for z in ("90265", "95954")
                     for h in [read(B, rf"Without {z} \([\w ]+\): " + " ".join([r"\$([\d.]+)"] * 5), *"12345")]],
        },
        "paradise": read(B, r"Paradise \(95969\) band: (\d) \| share of all catastrophe loss: (\d+%)", "band", "share"),
        "share2018": read(B, r"loss from 2018: (\d+%)", "share")["share"],
        "actions": [action(a) for a in ["Refer", "Check", "Standard", "Can't score, refer"]],
        "closerLook": read(B, r"Any closer look: (\d+%) of ZIPs, (\d+%) of insured value, (\d+%) of cat", "zipShare", "valueShare", "lossShare"),
        "replay": {
            "passEarly": read("REPLAY_PROTOCOL.md", r"flagged 6\+ hours before peak growth \| (70%) or more", "v")["v"],
            "passFalse": read("REPLAY_PROTOCOL.md", r"destroyed no homes \| Under (50%)", "v")["v"],
            **read(P, r"\n\nPRIMARY RULE\nfast growth\s+4km 7h \| fires flagged 6h\+ before peak\s+(\d+%), ever\s+(\d+%) \| flagged fires with no homes lost\s+(\d+%) \(\d+\) \| homes warned\s+(\d+%), possibly\s+(\d+%)",
                   "early", "ever", "noHomes", "warned", "possibly"),
            **read(P, r"4km 4h \| fires flagged 6h\+ before peak\s+(\d+%)", "early4h"),
            **read(P, r"already inside the fire's FIRST satellite record: (\d+%)", "inFirst"),
            **read(P, r"\n\s+Camp 2018.*\s([\d.]+)\n", "campInFirst"),
            **read(P, r"Without the Camp Fire: homes warned (\d+%), possibly (\d+%)", "warnedNoCamp", "possiblyNoCamp"),
            **read(P, r"destroyed 2018-2021: (\d+) \|[^|]*\| fires: (\d+) of", "homes", "fires"),
        },
        "house": {
            "all": read(R, r"all records boosted trees[^\n]*? AUC ([\d.]+) Brier", "auc")["auc"],
            "completeLow": read(R, r"complete records boosted trees[^\n]*? AUC ([\d.]+) Brier", "auc")["auc"],
            "completeHigh": read(R, r"complete records logistic[^\n]*? AUC ([\d.]+) Brier", "auc")["auc"],
            "heldOutAll": read(R, r"\nbuilding \+ year built\s+held-out fires\s+n=\d+ AUC=([\d.]+)", "auc")["auc"],
            "heldOutComplete": read(R, r"\ncomplete records only, \+ year built\s+held-out fires\s+n=\d+ AUC=([\d.]+)", "auc")["auc"],
            **read(R, r"destroyed with any unknown (0\.\d{3})\d* survived with any unknown (0\.\d{3})\d*", "destroyedUnknown", "survivedUnknown"),
        },
        "satellite": [
            {"period": "2019 to 2023", "rows": [
                satellite("2019-2023", "detections per km2 in ZIP", "Satellite detections alone"),
                satellite("2019-2023", "FEMA + detections per km2 in ZIP", "FEMA plus detections"),
                growth("2019-2023", "FEMA + count of fast fires nearby", "FEMA plus nearby fast fires")]},
            {"period": "2021 to 2023", "rows": [
                satellite("2021-2023", "detections per km2 in ZIP", "Satellite detections alone"),
                satellite("2021-2023", "FEMA + detections per km2 in ZIP", "FEMA plus detections"),
                growth("2021-2023", "FEMA + count of fast fires nearby", "FEMA plus nearby fast fires")]},
        ],
        "memo": read("RESULTS_15_memo_template.txt", r"passed every check: (\d+) of (\d+)", "passed", "tested"),
        "v1": {
            **read(V, r"Raw files: ([\d,]+) detections", "raw"), **read(V, r"v1 app: ([\d,]+) detections", "shown"),
            **read(V, r"Years counted twice: (\d+) of (\d+)", "doubled", "years"), **read(V, r"Overstatement: (\d+%)", "over"),
            "rows": [{"year": str(y), **read(V, rf"\n{y}\s+([\d,]+)\s+([\d,]+)\s+([\d.]+)", "raw", "shown", "ratio")}
                     for y in range(2014, 2025)],
        },
    }
