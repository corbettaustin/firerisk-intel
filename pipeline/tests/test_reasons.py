from firerisk.reasons import build_reasons, money, one_decimal, short_reason


def row(**kw):
    base = dict(status="scored", rate=0.5, band=4, bandLow=4, bandHigh=4, below=79, lossTotal=0, lossRank=None,
                insurerFireScore=1.5, insurerBand=4)
    return {**base, **kw}


def test_money_rounds_for_reading():
    assert money(2_164_000_000) == "$2.2 billion"
    assert money(772_400_000) == "$772 million"
    assert money(4_310_000) == "$4.3 million"
    assert money(25_300) == "$25,300"


def test_scores_round_the_way_the_app_rounds():
    # JavaScript's toFixed rounds an exact half up. Python's format rounds it to the even digit.
    assert [one_decimal(v) for v in (0.25, 0.35, 2.25, 1.05, 3)] == ["0.3", "0.3", "2.3", "1.1", "3.0"]


def test_main_reason_states_the_rank():
    assert build_reasons(row())[0] == (
        "FEMA's expected wildfire loss ranks higher here than in 79% of scored California ZIP codes.")


def test_zero_expected_loss_is_not_called_a_rank():
    first = build_reasons(row(rate=0, band=1, bandLow=1, bandHigh=1, below=0, insurerBand=1))[0]
    assert first == ("FEMA's file puts expected wildfire building loss at zero here. "
                     "That is an estimate, not proof that a fire can't happen.")


def test_low_band_with_high_parts_says_why_it_needs_a_check():
    first = build_reasons(row(band=2, bandLow=1, bandHigh=5, below=40, insurerBand=2))[0]
    assert "parts of it rank as high as band 5" in first


def test_uneven_high_zip_is_flagged():
    text = " ".join(build_reasons(row(band=5, bandLow=2, bandHigh=5, below=95, insurerBand=5)))
    assert "as low as band 2" in text


def test_zero_losses_are_not_presented_as_safety():
    text = " ".join(build_reasons(row()))
    assert "no catastrophe fire or smoke losses" in text and "doesn't mean low risk" in text


def test_insurer_disagreement_is_named():
    text = " ".join(build_reasons(row(band=2, bandLow=2, bandHigh=2, below=30, insurerFireScore=2.4, insurerBand=5)))
    assert "2.4 out of 4" in text and "higher than this band suggests" in text


def test_cant_score_never_says_low():
    reasons = build_reasons(row(status="cant_score", band=None, bandLow=None, bandHigh=None, below=None,
                                insurerBand=None, insurerFireScore=None))
    assert 2 <= len(reasons) <= 4
    assert "no score" in reasons[0]
    assert "low" not in reasons[0].lower()


def test_every_row_gets_two_to_four_reasons():
    for band in range(1, 6):
        for high in range(band, 6):
            for low in range(1, band + 1):
                for ib in (None, 1, 5):
                    n = len(build_reasons(row(band=band, bandLow=low, bandHigh=high, insurerBand=ib, lossTotal=5e6)))
                    assert 2 <= n <= 4


def test_short_reason_for_the_table():
    short = lambda **kw: short_reason(row(**kw))
    assert short(band=5, bandHigh=5, below=95) == "Top 10% in California for expected wildfire loss"
    assert short(band=4, below=79) == "Higher expected wildfire loss than 79% of ZIP codes"
    assert short(band=2, bandLow=1, bandHigh=5, below=40) == "Parts of this ZIP code rank as high as band 5"
    assert short(band=1, bandLow=1, bandHigh=2, below=10) == "Lower half in California for expected wildfire loss"
    assert short(band=3, bandHigh=3, below=72, lossRank=1, lossTotal=4e9) == (
        "Higher expected wildfire loss than 72% of ZIP codes; largest past loss in the state file")
    assert short(status="cant_score", band=None, bandHigh=None, below=None) == "No FEMA data to match this ZIP code"
