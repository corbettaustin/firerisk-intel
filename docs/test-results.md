# Test results

Run on Dec 16, 2026, on Windows 11 with Node 24 and Python 3.11. Failures are listed beside passes.

## Score tests

| Test | Pass mark | Result | Verdict |
|---|---|---|---|
| Loaded totals | Equal to the state's, for six years and the grand total, across 10 measures | All equal. Premium is $66,129,877,676, and dwelling fire loss from catastrophes is $8,246,091,506. | Pass |
| ZIP code counts | 2,105 insured, 1,765 scored, 340 not scored | Same | Pass |
| Ranking of 2021 to 2023 losses | Gini at or above insurers' 2020 fire score | 0.73 against 0.69. The 90% ranges overlap. | Pass |
| Loss rises with each band | Every step, in both periods | It does | Pass |
| Band order without any one of the ten largest losses | Order holds all 10 times | Bands 3 and 4 swap without 90265 or 95954 | **Fail** |
| Largest loss is in a high band | None set | Paradise (95969) is in band 3 of 5 | **Miss** |

Over the longer period, 2019 to 2023, the score ranked slightly below insurers' 2018 fire score: 0.56 against 0.59. Those ranges also overlap.

## Fire alert test

I wrote down the pass marks before the replay ran.

| Test | Pass mark | Result | Verdict |
|---|---|---|---|
| Home-destroying fires flagged six hours before peak growth | 70% or more | 27% | **Fail** |
| Flagged fires that destroyed no homes | Under 50% | 51% | **Fail** |

The alert was cut. The raw output is in [`RESULTS_11_replay.txt`](../evidence/RESULTS_11_replay.txt).

## Memo test

| Version | Memos | Passed | Verdict |
|---|---|---|---|
| Standard template | 20 | 20 | Pass |
| AI | 0 | 0 | **Not tested.** There was no key. |

The 20 ZIP codes cover all five bands and four without a score. The memos are in [`RESULTS_15_memo_template.txt`](../evidence/RESULTS_15_memo_template.txt). A separate automated test checks the template for all 2,105 ZIP codes.

## Release checks

| Check | Verdict | Evidence |
|---|---|---|
| Loaded totals equal the state's for every year, and the same check fails on version 1 | Pass | [`reconciliation.json`](../data/reconciliation.json). Version 1 is off by 38%. |
| The model passes the holdout tests | **Partly.** The ranking passes, and the leave-one-out test fails. | Score tests in this file |
| Scores are frozen and published with a hash before the state's next release | Pass | Public on GitHub since Dec 16, 2026. On that day, the state's file was still the one from Dec 10, 2025. [Frozen scores](frozen-scores.md) |
| A ZIP code without data says "Can't score," never "Low" | Pass | Automated tests, and 95352 and 10001 in a browser |
| The same ZIP code never gets conflicting advice on two pages | Pass | Every page reads the same row. A test compares the memo's action with the band for every ZIP code. |
| Someone else can run the repository from the README alone | **Partly.** A clean clone works. No other person has tried it. | Clean clone test in this file |
| If NASA's service is down, the map shows saved data with its time, or says "unavailable" | Pass | Automated tests, and both cases in a browser |
| The AI memo passes a published test of at least 20 ZIP codes | **Partly.** The template passes. The AI version is untested. | Memo test in this file |
| The AI key stays in Replit's secret storage, and the memo button has a daily limit | **Partly.** The limits work, but a restart clears them. No key exists yet. | Automated tests, and [decision 12](decision-log.md) |

## Browser checks

I used the running app at 1280 px and 375 px wide. I did these checks by hand, so there is no results file for them.

| Case | Result |
|---|---|
| Sort, filter, and keyboard use on the portfolio check | Works |
| CSV file with the wrong headings | Says what is wrong and keeps the old table |
| CSV file with a short ZIP code, a missing value, a negative value, and a repeated ZIP code | Names each bad row, loads the rest, and adds the repeated values |
| ZIP code that can't be scored, and one outside California | "Can't score, refer" |
| Live feed | 10 fires in California at the time of the check |
| Failed call with no saved result | "NASA feed unavailable" |
| Failed call with a saved result | Shows the saved fires with their time |
| No fires | "No tracked fires in California in the last 7 days" |
| Sideways scrolling at 375 px | None on any of the four screens |

To repeat the feed cases, build the app and run `npm run try:feed -- down`, `empty`, or `saved`.

Problems found this way and fixed: after an update, a returning visitor's browser mixed old data with new code and showed a blank page, pages returned an error when the project sat in a folder with a dot in its name, negative amounts showed as "$-257,650," and a screen reader would have heard "0 fires" while the feed was down.

## Independent reviews

Two AI reviewers that hadn't seen the build checked the finished branch. Neither is a human review.

### First review, by a second Claude agent

It found no critical bugs and these problems:

- The ranking text counted ties as lower, so it overstated the rank of 205 ZIP codes. I corrected the file and froze it again.
- A pasted amount such as `$1,200,000` without quotes loaded as $1. The app now refuses the row and says why.
- The memo checks let through number words such as "tenfold," advice to insurers, and a loss labeled as premium. My first fix was incomplete, as the next review shows.
- The app's text left out results that mattered, such as a better score for the house model and the weight of one fire in the replay.

### Second review, by OpenAI Codex

Codex recomputed the scores from the source files and matched every expected-loss rate, yearly total, and action. It found no critical bugs, 12 important problems, and 10 minor ones. I checked each one against the code.

Fixed:

- Two ZIP codes were in band 5 while two others with the same rate were in band 4. The neighborhood range was also too wide for 39 ZIP codes. I froze the scores again as [version 2.0.2](frozen-scores.md).
- Some broken CSV rows loaded with the wrong amount, such as an unquoted `1,200,000` in a file with extra columns.
- The memo checks still let through advice such as "Bind coverage immediately." The AI now writes only the explanation. The app writes the band, the action, and the next step.
- The hourly memo limit reset at midnight UTC.
- A partial reply from NASA counted as a full one, and one broken fire outline could blank the page.
- The app called 2021 to 2023 losses "later losses," although FEMA's file is newer than they are. The text now says that the test looks back.
- Two passes on the Evidence page were typed in. Each verdict now comes from the results.
- The README named a Node version that is too old for the test tools.
- Smaller fixes cover negative bars in the loss chart, rounding, upload messages, privacy wording, and states where the server doesn't answer.

Codex then checked the fixes and asked for more, all done:

- A CSV file with a line break inside a quoted cell could load a made-up row. The app now refuses the whole file and says why.
- A NASA reply whose total shrank partway, or with no readable records, counted as a good one.
- A broken page could throw away an uploaded portfolio.
- The memo said that neighborhoods "range" between two bands, although up to a fifth of the building value can sit outside them. It now says "most of its building value."
- The app said the frozen test uses losses that the score hasn't seen. FEMA's December 2025 file could already reflect some fires from 2024 and 2025, so the text now says that the test is fairer, not perfect.
- Smaller fixes cover cents, the 2 MB limit, equal band values, Node versions, and the cleaning check.

Not changed:

- **Memo counts in memory.** A restart still clears them. [Decision 12](decision-log.md) explains why.
- **Random order for ties.** The historical ranking test puts tied ZIP codes in random order. Codex averaged the ties and got -0.457 for recent losses, where the test shows -0.44. I kept the original result, and the page explains the ties.
- **Strict memo checks.** They reject some correct sentences. The app then uses the template, which is the safer mistake.
- **The author's name in the credits.** Codex flagged it as personal information. It is the credit line for this project, so it stays.

## Clean clone test

I split `firerisk-intel/` into its own repository, cloned it into an empty folder, and followed the README.

| Step | Result |
|---|---|
| `npm ci` | No known vulnerabilities |
| `npm test` | 195 of 195 pass |
| `npm run build`, then `npm start` | The app starts and the home page loads |
| `npm run freeze:check` | The hash matches |
| `python -m pytest pipeline/tests` | 47 pass. 3 are skipped, because they need the raw downloads. |

## Public app check

I published the app on Replit on Dec 16, 2026, at [firerisk-intel.replit.app](https://firerisk-intel.replit.app). It runs without an AI key, on one machine at most.

| Check | Result |
|---|---|
| The public scores file matches the frozen fingerprint | Yes |
| The four pages at a phone's width, 375 pixels, in a desktop browser | All load, with no sideways scroll |
| An upload of three ZIP codes | Loaded, and the count updated |
| A memo for 95969 | The standard template, with a note that there is no AI key |
| NASA's live feed | 10 fires, all readable |
| Replit's analytics script | Blocked by the app's security rules, so Replit doesn't count visitors. Each page logs an error in the browser console. |

## Not tested

- Whether Replit passes each visitor's address to the app. If it doesn't, all visitors share one memo limit. The limit only runs with an AI key, so check this before you add one.
- The AI memo with a real key.
- A real phone, Safari, Firefox, and a real screen reader.
- Any underwriter's reaction.
