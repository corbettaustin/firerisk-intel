# Live-fire replay: rules fixed before results

Written 2026-12-16 11:35 local time, before the archive was downloaded or joined to home losses.

## Question
If the live-fire view had existed in 2018 to 2021, would it have flagged a ZIP code before homes there burned, and how often would it have raised a false alarm?

## Data
- NASA FEDS large-fire perimeter archive, California, 2018 to 2021. Two steps a day, from satellite passes at about 1:30 am and 1:30 pm local time.
- CAL FIRE damage inspections: homes destroyed (single and multiple residences).
- Census ZIP areas.

## Primary rule
- **Fire flag:** the fire grew at least 1,435 ha in the latest 12-hour step, or at least 2,870 ha over the latest two steps. This is the California threshold from Balch et al. 2024, applied to each step.
- **ZIP flag:** the ZIP area is within 4 km of a flagged fire's perimeter at that step. Balch et al. use 4 km for exposure.
- **Delay:** an alert becomes visible 7 hours after the satellite pass: up to 3 hours for detections to publish (my assumption) plus about 4 hours for NASA to build the perimeter (NASA's figure). I also report a 4-hour delay.

## Measures
1. **Pass mark from the report:** at least 70% of home-destroying fires flagged 6 or more hours before the pass that records peak growth, and fewer than half of flagged fires destroyed no homes.
2. **More direct measure:** each destroyed home burned between the last pass that did not cover it and the first pass that did. A home counts as warned only if its ZIP alert was visible before that window opened. It counts as possibly warned if the alert was visible before the window closed.
3. **ZIP false alarms:** share of flagged fire-and-ZIP pairs with no destroyed home.

## Sensitivity runs, not used for the verdict
Lower growth thresholds (half and one quarter), a 10 km distance, and "any tracked fire nearby" with no growth rule.

## Known limits before starting
- The archive holds only fires that became large, so false alarms from small fires are not counted. The true false-alarm rate is higher.
- The archive was processed after the fact. A live feed could be less complete.

## Details added after checking the file structure, before computing any result
- A home belongs to the first perimeter that comes within 500 m of it, from the incident's start date to 90 days after. 500 m is the perimeter error reported by the FEDS authors.
- Growth is the area gained since the fire's previous record. A fire's first record counts as growth from zero.
- Records stamped 00:00 are treated as the 1:30 am pass, and 12:00 as the 1:30 pass in the afternoon.

## Corrections made after the first run
The first run showed two data faults. I fixed one, partly addressed the other, and reran. Both runs fail the pass mark.
- NASA reuses some fire IDs in later years. The 2021 Dixie Fire shared an ID with a 2020 fire. A gap of more than 20 days now starts a new fire.
- NASA can merge neighboring fires. Carr's "peak" came from a later fire nearby. Peak growth is now measured only up to the last pass that covered a destroyed home. This did not fix Carr, because a home in the later fire is still attached to it. Carr's score doesn't change: its first flag came more than 6 hours before its true peak on July 28 as well.
The alert rule, distances, delays, and pass mark did not change.

## Result: fail

| Measure | Pass mark | Result |
|---|---|---|
| Home-destroying fires flagged 6+ hours before peak growth | 70% or more | 27% (39% with a 4-hour delay) |
| Flagged fires that destroyed no homes | Under 50% | 51% |
| Destroyed homes whose ZIP was flagged before they could have burned | Not set | 14%, and at most 27% |
| The same, without the Camp Fire | Not set | 33%, and at most 41% |
| Flagged fire-and-ZIP pairs with no destroyed home | Not set | 69% |

One sensitivity run passed the early-flag mark: any tracked fire within 10 km, with a 4-hour delay, reached 76%. It failed on false alarms, at 83%. No run passed both marks.
