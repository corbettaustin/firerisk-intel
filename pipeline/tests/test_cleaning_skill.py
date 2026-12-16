"""The checker that ships with the dataset-cleaning-check skill."""
import subprocess
import sys
from pathlib import Path

SCRIPT = Path(__file__).parents[2] / "ai-enablement/skills/dataset-cleaning-check/check_dataset.py"
HEAD = "latitude,longitude,day\n"


def run(tmp_path, files, *args):
    for name, rows in files.items():
        (tmp_path / name).write_text(HEAD + "".join(f"{r}\n" for r in rows), encoding="utf-8")
    p = subprocess.run([sys.executable, str(SCRIPT), *[str(tmp_path / n) for n in files], *args], capture_output=True, text=True, encoding="utf-8")
    return p.returncode, p.stdout + p.stderr


CLEAN = {"a.csv": ["34,-118,2019-01-01", "35,-119,2019-06-01"], "b.csv": ["36,-120,2020-01-01"]}
BOUNDS = ["--date", "day", "--bounds", "latitude=32.5:42", "--bounds", "longitude=-124.5:-114"]


def test_clean_files_pass(tmp_path):
    code, out = run(tmp_path, CLEAN, *BOUNDS, "--expect-rows", "3")
    assert code == 0 and "No problems found" in out


def test_a_file_loaded_twice_fails(tmp_path):
    code, out = run(tmp_path, {**CLEAN, "a (1).csv": CLEAN["a.csv"]}, *BOUNDS)
    assert code == 1 and "a (1).csv shares 2 of its 2 rows with a.csv" in out and "dates overlap" in out


def test_repeated_rows_wrong_total_and_out_of_bounds_fail(tmp_path):
    code, out = run(tmp_path, {"a.csv": ["34,-118,2019-01-01"] * 2 + ["51,-118,2019-01-02"]}, *BOUNDS, "--expect-rows", "2")
    assert code == 1
    assert "1 repeated row" in out and "1 row outside latitude" in out and "3 rows, but the source says 2" in out


def test_unreadable_dates_and_blank_bounds_fail(tmp_path):
    code, out = run(tmp_path, {"a.csv": ["34,-118,soon", ",-118,2019-01-02"]}, *BOUNDS)
    assert code == 1 and "1 row without a readable date" in out and "1 row without a number in latitude" in out


def test_a_copy_with_its_columns_in_another_order_is_still_a_copy(tmp_path):
    (tmp_path / "a.csv").write_text("latitude,longitude\n34,-118\n", encoding="utf-8")
    (tmp_path / "b.csv").write_text("longitude,latitude\n-118,34\n", encoding="utf-8")
    code, out = run(tmp_path, {}, str(tmp_path / "a.csv"), str(tmp_path / "b.csv"))
    assert code == 1 and "b.csv shares 1 of its 1 rows with a.csv" in out


def test_files_with_the_same_name_in_two_folders_stay_apart(tmp_path):
    paths = []
    for folder, day in (("x", "2019-01-01"), ("y", "2020-01-01"), ("z", "2019-01-01")):
        (tmp_path / folder).mkdir()
        (tmp_path / folder / "fires.csv").write_text(f"day\n{day}\n", encoding="utf-8")
        paths.append(str(tmp_path / folder / "fires.csv"))
    code, out = run(tmp_path, {}, *paths)
    assert code == 1 and "shares 1 of its 1 rows" in out


def test_a_shared_row_is_found_when_other_rows_change_the_number_type(tmp_path):
    (tmp_path / "a.csv").write_text("latitude,longitude\n34,-118\n", encoding="utf-8")
    (tmp_path / "b.csv").write_text("longitude,latitude\n-118,34\n-119.5,35.5\n", encoding="utf-8")
    code, out = run(tmp_path, {}, str(tmp_path / "a.csv"), str(tmp_path / "b.csv"))
    assert code == 1 and "b.csv shares 1 of its 2 rows with a.csv" in out
