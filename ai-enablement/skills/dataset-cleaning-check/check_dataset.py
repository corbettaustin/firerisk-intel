"""Check CSV files before anyone uses them. Needs pandas. It reads files and changes nothing.
Source: new in Dec 2026, written for the rebuilt dataset-cleaning-check skill.

python check_dataset.py a.csv b.csv --date acq_date --bounds latitude=32.5:42 --expect-rows 1000
"""
import argparse
import sys
from pathlib import Path

import pandas as pd


def rows(n):
    return f"{n:,} row" + ("" if n == 1 else "s")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("files", nargs="+", type=Path)
    ap.add_argument("--date", help="date column, to find files whose dates overlap")
    ap.add_argument("--bounds", action="append", default=[], metavar="COLUMN=LOW:HIGH")
    ap.add_argument("--expect-rows", type=int, help="row count that the source publishes")
    args = ap.parse_args()
    problems, seen, spans, total = [], {}, {}, 0

    for path in args.files:
        name = path.name if path.name not in seen else str(path)
        d = pd.read_csv(path, dtype=str, keep_default_na=False)  # As text, so one decimal in a column doesn't turn 34 into 34.0.
        total += len(d)
        print(f"{name}: {rows(len(d))}")
        d = d[sorted(d.columns)]  # A copy with its columns in another order is still a copy.
        keys = pd.util.hash_pandas_object(d, index=False)
        repeated = int(keys.duplicated().sum())
        if repeated:
            problems.append(f"{name} has {repeated:,} repeated row{'' if repeated == 1 else 's'}")
        for other, known in seen.items():
            shared = int(keys.isin(known).sum())
            if shared:
                problems.append(f"{name} shares {shared:,} of its {len(d):,} rows with {other}")
        seen[name] = set(keys)
        for rule in args.bounds:
            column, limits = rule.split("=", 1)
            low, high = map(float, limits.split(":"))
            values = pd.to_numeric(d[column], errors="coerce")
            blank, outside = int(values.isna().sum()), int(((values < low) | (values > high)).sum())
            if blank:
                problems.append(f"{name} has {rows(blank)} without a number in {column}")
            if outside:
                problems.append(f"{name} has {rows(outside)} outside {column} {low:g} to {high:g}")
        if args.date:
            dates = pd.to_datetime(d[args.date], errors="coerce")
            if dates.isna().any():
                problems.append(f"{name} has {rows(int(dates.isna().sum()))} without a readable date")
            for other, (start, end) in spans.items():
                if dates.min() <= end and start <= dates.max():
                    problems.append(f"{name} and {other}: dates overlap")
            spans[name] = (dates.min(), dates.max())

    print(f"Total: {rows(total)}")
    if args.expect_rows is not None and total != args.expect_rows:
        problems.append(f"The files hold {rows(total)}, but the source says {args.expect_rows:,}")
    print("\n".join(f"PROBLEM: {p}" for p in problems) if problems else "No problems found.")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
