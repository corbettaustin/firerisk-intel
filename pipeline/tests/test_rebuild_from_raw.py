"""Rebuild from the raw state, FEMA, and Census files. Skipped when those files aren't on the machine."""
import json

import pytest

from firerisk import build, cdi


@pytest.fixture(scope="module")
def records(raw_dir):
    return cdi.read_records(raw_dir / "cdi_loss.xlsx")


def test_every_state_record_loads(records):
    assert len(records) == 197_290


def test_totals_match_the_published_sheet_for_every_year_and_measure(records, raw_dir):
    published = cdi.published_totals(raw_dir / "cdi_loss.xlsx")
    ours = cdi.computed_totals(records)
    assert sorted(published) == ["2018", "2019", "2020", "2021", "2022", "2023", "Grand Total"]
    assert ours == published
    assert published["Grand Total"]["premium"] == 66_129_877_676
    assert published["Grand Total"]["catCovAFireLoss"] == 8_246_091_506


def test_rebuild_reproduces_the_frozen_scores(raw_dir, root):
    rebuilt = build.build_scores(raw_dir)
    frozen = json.loads((root / "data" / "scores_v2.json").read_text(encoding="utf-8"))
    assert rebuilt["zips"] == frozen["zips"]
    assert rebuilt["meta"]["counts"] == {"insured": 2105, "scored": 1765, "cantScore": 340}
