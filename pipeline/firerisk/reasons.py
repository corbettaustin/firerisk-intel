"""Write two to four plain reasons for each ZIP from fixed rules. No model or AI is involved."""
from decimal import ROUND_HALF_UP, Decimal


def one_decimal(v):
    """Round an exact half up, as JavaScript's toFixed does, so this text and the app show the same digit."""
    return str(Decimal(v).quantize(Decimal("0.1"), ROUND_HALF_UP))


def money(v):
    if v >= 1e9:
        return f"${one_decimal(v / 1e9)} billion"
    if v >= 1e8:
        return f"${v / 1e6:.0f} million"
    if v >= 1e6:
        return f"${one_decimal(v / 1e6)} million"
    return f"${v:,.0f}"


def _main(r):
    if r["status"] == "cant_score":
        return ("The Census maps no area for this ZIP code, as with many PO box ZIP codes. "
                "FEMA's data can't be matched, so there is no score.")
    if r["below"] == 0:
        return ("FEMA's file puts expected wildfire building loss at zero here. "
                "That is an estimate, not proof that a fire can't happen.")
    base = f"FEMA's expected wildfire loss ranks higher here than in {r['below']}% of scored California ZIP codes"
    if r["band"] <= 3 and r["bandHigh"] >= 4:
        return f"{base}, and parts of it rank as high as band {r['bandHigh']}."
    return base + "."


def _spread(r):
    if r["status"] == "cant_score" or r["band"] - r["bandLow"] < 2:
        return None
    return f"Risk is uneven inside this ZIP code. Parts of it rank as low as band {r['bandLow']}."


def _losses(r):
    if r["lossTotal"] <= 0:
        return ("The state file shows no catastrophe fire or smoke losses here from 2018 to 2023. "
                "That alone doesn't mean low risk.")
    text = f"Insurers reported {money(r['lossTotal'])} in catastrophe fire and smoke losses here from 2018 to 2023"
    if r["lossRank"] == 1:
        return text + ", the most of any ZIP code in the state file."
    if r["lossRank"] and r["lossRank"] <= 10:
        return text + ", one of the ten largest totals in the state file."
    return text + "."


def _insurers(r):
    if r["status"] == "cant_score" or r["insurerBand"] is None or abs(r["insurerBand"] - r["band"]) < 2:
        return None
    side = "higher" if r["insurerBand"] > r["band"] else "lower"
    return (f"Insurers' own average fire score in 2020 was {one_decimal(r['insurerFireScore'])} out of 4, "
            f"which ranks {side} than this band suggests.")


def build_reasons(r):
    return [t for t in (_main(r), _spread(r), _losses(r), _insurers(r)) if t]


def short_reason(r):
    """The one line shown in the portfolio table. It names what triggered the action."""
    if r["status"] == "cant_score":
        return "No FEMA data to match this ZIP code"
    if r["band"] == 5:
        text = "Top 10% in California for expected wildfire loss"
    elif r["band"] < 3 and r["bandHigh"] >= 4:
        text = f"Parts of this ZIP code rank as high as band {r['bandHigh']}"
    elif r["band"] < 3:
        text = "Lower half in California for expected wildfire loss"
    else:
        text = f"Higher expected wildfire loss than {r['below']}% of ZIP codes"
    if r["lossRank"] == 1:
        return text + "; largest past loss in the state file"
    if r["lossRank"] and r["lossRank"] <= 10:
        return text + "; one of the ten largest past losses"
    return text
