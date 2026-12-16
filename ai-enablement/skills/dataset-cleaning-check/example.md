# Example: version 1 counted five years twice

I ran this check in December 2026 on the NASA MODIS files from the May project. The team missed this error in May.

**Dataset:** MODIS fire detections, 2014 to 2024, one CSV file for each year
**Verdict:** not safe yet

## What the checker found

```
modis_2019_United_States (1).csv: 107,213 rows
modis_2019_United_States.csv: 107,213 rows
PROBLEM: modis_2019_United_States.csv shares 107,213 of its 107,213 rows with modis_2019_United_States (1).csv
```

The 2019 file had been saved twice.

## What the loaded copy showed

I compared the app's counts with the raw files, using the app's own map rectangle:

| Year | Raw files | Version 1 app | Ratio |
|---|---|---|---|
| 2018 | 24,472 | 24,472 | 1.0 |
| 2019 | 5,918 | 11,836 | 2.0 |
| 2020 | 50,727 | 50,727 | 1.0 |
| 2021 | 45,931 | 91,862 | 2.0 |

Ratios of exactly 2.0 appeared in five of 11 years: 2019, 2021, 2022, 2023, and 2024.

**Effect:** the app showed 283,567 detections, and the raw files hold 205,057. The app also named 2021 as the peak year, and the real peak is 2020.

**What I don't know:** why the other four years doubled. The folder holds only one copy of each of those files, so the files alone don't explain it.

The full table is in [`RESULTS_14_v1_count.txt`](../../../evidence/RESULTS_14_v1_count.txt).

**The fix in version 2:** the build adds up every year and stops if a total differs from the published one.
