"""Checks on the committed files. These run from a clean clone without the raw data."""
import bisect
import collections
import json
import re

import pytest

from firerisk.evidence import leaves


def load(root, name):
    return json.loads((root / "data" / name).read_text(encoding="utf-8"))


@pytest.fixture(scope="module")
def scores(root):
    return load(root, "scores_v2.json")


def test_expected_counts(scores):
    status = collections.Counter(z["status"] for z in scores["zips"])
    assert status == {"scored": 1765, "cant_score": 340}
    assert len({z["zip"] for z in scores["zips"]}) == 2105


def test_unscored_zips_hold_two_hundredths_of_a_percent(scores):
    value = collections.Counter()
    for z in scores["zips"]:
        value[z["status"]] += sum(z["insuredValue"].values())
    assert round(value["cant_score"] / sum(value.values()), 4) == 0.0002


def test_a_zip_without_data_never_gets_a_band(scores):
    for z in scores["zips"]:
        if z["status"] == "cant_score":
            assert z["rate"] is None and z["band"] is None and z["bandLow"] is None and z["bandHigh"] is None
            assert z["action"] == "Can't score, refer"


def test_actions_follow_the_rule_everywhere(scores):
    for z in scores["zips"]:
        if z["status"] != "scored":
            continue
        assert 1 <= z["bandLow"] <= z["bandHigh"] <= 5
        want = "Refer" if z["band"] >= 4 else "Check" if z["band"] == 3 or z["bandHigh"] >= 4 else "Standard"
        assert z["action"] == want, z["zip"]


def test_every_row_has_two_to_four_reasons_and_six_years(scores):
    years = {"2018", "2019", "2020", "2021", "2022", "2023"}
    for z in scores["zips"]:
        assert 2 <= len(z["reasons"]) <= 4
        for f in ("insuredValue", "premium", "policies", "catLoss"):
            assert set(z[f]) == years


def test_every_field_names_its_source_and_date(scores):
    described = set(scores["meta"]["sources"])
    for field in scores["zips"][0]:
        assert field in described, field
    assert all(s["name"] and s["date"] for s in scores["meta"]["sources"].values())


def test_totals_match_the_published_sheet(root):
    rec = load(root, "reconciliation.json")
    assert rec["published"] == rec["loaded"]
    assert rec["published"]["Grand Total"]["premium"] == 66_129_877_676
    assert rec["published"]["Grand Total"]["catCovAFireLoss"] == 8_246_091_506
    assert len(rec["published"]) == 7


def test_sample_portfolio_meets_the_brief(root, scores):
    by_zip = {z["zip"]: z for z in scores["zips"]}
    sample = load(root, "sample_portfolio.json")
    rows = [by_zip[r["zip"]] for r in sample["rows"]]
    assert len(rows) == 40 == len({r["zip"] for r in rows})
    assert {r["band"] for r in rows} == {1, 2, 3, 4, 5, None}
    assert sum(r["status"] == "cant_score" for r in rows) == 1
    assert "95969" in {r["zip"] for r in rows}
    assert len({r["county"] for r in rows if r["county"]}) >= 12
    assert sample["label"] == "Sample portfolio, made-up values"
    assert all(r["insuredValue"] > 0 for r in sample["rows"])


def test_every_scored_zip_has_a_shape(root, scores):
    shapes = {f["properties"]["zip"] for f in load(root, "zip_shapes.json")["features"]}
    assert {z["zip"] for z in scores["zips"] if z["status"] == "scored"} <= shapes


def test_every_evidence_number_appears_in_its_results_file(root):
    items = list(leaves(load(root, "evidence.json")))
    assert len(items) > 60
    for path, leaf in items:
        text = (root / "evidence" / leaf["file"]).read_text(encoding="utf-8")
        assert leaf["quote"] in text, path
        assert leaf["v"] in leaf["quote"], path


def test_zips_with_the_same_rate_share_a_band(scores):
    bands = collections.defaultdict(set)
    for z in scores["zips"]:
        if z["status"] == "scored":
            bands[z["rate"]].add(z["band"])
    assert [r for r, b in bands.items() if len(b) > 1] == []


def test_published_cutoffs_reproduce_every_band(scores):
    tops = scores["meta"]["bandTopRates"]
    for z in scores["zips"]:
        if z["status"] == "scored":
            assert z["band"] == bisect.bisect_left(tops, z["rate"]) + 1, z["zip"]


def test_neighborhood_range_is_not_stretched_to_the_zip_band(scores):
    by_zip = {z["zip"]: z for z in scores["zips"]}
    assert (by_zip["91008"]["bandLow"], by_zip["91008"]["bandHigh"]) == (5, 5)
    assert (by_zip["91761"]["bandLow"], by_zip["91761"]["bandHigh"]) == (1, 2)


def test_rank_text_is_true_for_every_zip(scores):
    """"Ranks higher than X%" has to count only ZIP codes with a strictly lower rate."""
    rows = [z for z in scores["zips"] if z["status"] == "scored"]
    rates = sorted(z["rate"] for z in rows)
    for z in rows:
        assert z["percentile"] == bisect.bisect_left(rates, z["rate"]) * 10000 // len(rates) / 10000, z["zip"]
        assert z["percentile"] < 1
        claims = re.findall(r"than (?:in )?(\d+)% of", " ".join([z["mainReason"], *z["reasons"]]))
        assert (z["percentile"] == 0) == (z["rate"] == 0), z["zip"]
        if z["rate"] == 0:
            assert not claims, z["zip"]
        assert all(int(c) == int(round(z["percentile"] * 10000) // 100) for c in claims), z["zip"]
