---
name: dataset-cleaning-check
description: Checks totals, duplicates, date overlap, and boundaries in a data file before anyone uses it. Use when someone adds a dataset, combines files, loads a database, or asks whether a number is right.
---

# Dataset cleaning check

Find out whether a dataset is safe to use. Report problems before you fix anything.

## Steps

1. **Find the published total.** Ask for the source's own row count or sum. If there is none, count the raw files yourself and say so.
2. **Run the checker** on every raw file at once:

   ```
   python check_dataset.py data/*.csv --date acq_date --bounds latitude=32.5:42 --expect-rows 1000
   ```

3. **Check the loaded copy too.** Count rows by year in the database or app, and divide by the raw count for that year. A ratio of exactly 2.0 means that the year was loaded twice.
4. **Look at 10 rows by eye.** Check units, missing values, and codes such as `-999`.
5. **Report** with the template. Put failures first.
6. **Stop if a total doesn't match.** Don't delete rows until a person agrees on the cause.

## What each check catches

| Check | Catches |
|---|---|
| Total | Missing pages, double loads, and wrong filters |
| Duplicates within and between files | The same file saved twice, such as `data (1).csv` |
| Date overlap | Two files that cover the same days |
| Boundaries | Rows from the wrong place, swapped columns, and unit mistakes |

Two sensors can record the same fire, so some repeated rows are real. Ask before you remove them.

## Report template

```
Dataset:
Source and date:
Verdict: safe to use, or not safe yet
Total: loaded ___, published ___
Problems:
What I did not check:
Question for the owner:
```

See [example.md](example.md) for a real case.

Source: Rebuilt Dec 2026, from the data cleaning I taught teammates in May 2026. The original was not saved as a skill. The checker script is new.
