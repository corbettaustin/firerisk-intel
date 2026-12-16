import numpy as np
import pandas as pd
import pytest

from firerisk import score


def test_bands_use_the_fixed_shares():
    rates = pd.Series(np.arange(1, 101) / 1000.0, index=[f"{i:05d}" for i in range(100)])
    bands = score.assign_bands(rates)
    assert bands.value_counts().sort_index().to_dict() == {1: 25, 2: 25, 3: 25, 4: 15, 5: 10}
    assert bands.iloc[0] == 1 and bands.iloc[-1] == 5


def test_tract_losses_roll_up_by_share_of_land_area():
    # Tract A sits wholly in ZIP 1. Tract B is split one quarter to ZIP 1, three quarters to ZIP 2.
    rel = pd.DataFrame({
        "zip": ["1", "1", "2"], "tract": ["A", "B", "B"],
        "part_area": [10.0, 5.0, 15.0], "tract_area": [10.0, 20.0, 20.0],
    })
    tracts = pd.DataFrame({"tract": ["A", "B"], "eal": [100.0, 400.0], "building_value": [1000.0, 2000.0]})
    out = score.roll_up(rel, tracts)
    assert out.loc["1", "rate"] == pytest.approx((100 + 100) / (1000 + 500))
    assert out.loc["2", "rate"] == pytest.approx(300 / 1500)


def test_zip_without_building_value_gets_no_rate():
    rel = pd.DataFrame({"zip": ["1"], "tract": ["A"], "part_area": [1.0], "tract_area": [1.0]})
    tracts = pd.DataFrame({"tract": ["A"], "eal": [0.0], "building_value": [0.0]})
    assert "1" not in score.roll_up(rel, tracts).index


def test_spread_is_weighted_by_building_value():
    rates = np.array([1.0, 2.0, 3.0])
    weights = np.array([80.0, 15.0, 5.0])
    assert score.weighted_quantile(rates, weights, 0.10) == 1.0
    assert score.weighted_quantile(rates, weights, 0.90) == 2.0


@pytest.mark.parametrize("band,high,expected", [
    (5, 5, "Refer"), (4, 4, "Refer"), (3, 3, "Check"), (2, 4, "Check"), (1, 5, "Check"),
    (2, 3, "Standard"), (1, 1, "Standard"),
])
def test_action_rule(band, high, expected):
    assert score.action_for(band, high) == expected


def test_no_band_means_cant_score():
    assert score.action_for(None, None) == "Can't score, refer"


def test_float_noise_never_splits_a_tie():
    rates = pd.Series([1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 8.0, 9.2744412, 9.2744412000000001, 9.274441200000002])
    assert score.assign_bands(rates.map(score.published)).iloc[-3:].nunique() == 1


def test_a_tract_gets_the_band_of_a_zip_with_the_same_rate():
    rates = pd.Series([1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 8.0, 9.0, 9.0, 9.0, 12.0])
    assert score.band_of(rates.values, rates).tolist() == score.assign_bands(rates).tolist()


def test_share_below_counts_only_strictly_lower_rates():
    rates = pd.Series([0.0, 0.0, 1.0, 2.0])
    assert score.share_below(rates).tolist() == [0, 0, 0.5, 0.75]
