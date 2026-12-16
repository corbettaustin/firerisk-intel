"""Where each field comes from, and how old it is."""
CDI = ("California Department of Insurance, premiums, coverage, and losses by ZIP code",
       "Policy years 2018 to 2023, workbook refreshed Dec 10, 2025")
NRI = ("FEMA National Risk Index, census tracts", "December 2025 release")
CENSUS = ("Census Bureau ZIP-to-tract file", "2020")
RULE = ("Fixed rule in pipeline/firerisk", "Set Dec 16, 2026")


def _s(*parts):
    return {"name": "; ".join(p[0] for p in parts), "date": "; ".join(p[1] for p in parts)}


FIELD_SOURCES = {
    "zip": _s(CDI), "county": _s(CDI), "status": _s(NRI, CENSUS),
    "rate": _s(NRI, CENSUS), "percentile": _s(NRI, CENSUS),
    "band": _s(NRI, RULE), "bandLow": _s(NRI, RULE), "bandHigh": _s(NRI, RULE), "action": _s(RULE),
    "insuredValue": _s(CDI), "premium": _s(CDI), "policies": _s(CDI), "catLoss": _s(CDI),
    "insurerFireScore": {"name": CDI[0], "date": "Policy year 2020"},
    "mainReason": _s(RULE, NRI, CDI), "reasons": _s(RULE, NRI, CDI),
}
