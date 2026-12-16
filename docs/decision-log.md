# Decision log

All of these decisions were made on Dec 16, 2026. The first five also appear in the app.

## 1. Score ZIP codes, not houses

- **Options:** house score, ZIP code score, or both.
- **Evidence:** a house model looked strong on the 2025 Los Angeles fires, with a ROC AUC of 0.901. That score measures how well it tells destroyed houses from the rest: 1 is perfect and 0.5 is a coin flip. Inspectors often couldn't identify materials after a house burned, so the value "unknown" gave the answer away. With complete records only, the score fell to between 0.659 and 0.69. In a second test, on whole fires held out of training, it fell from 0.912 to 0.841.
- **Cost:** one ZIP code can hold both low-risk and high-risk streets. The app shows the range of bands inside each ZIP code.

## 2. Don't set a price

- **Options:** premium multiplier, expected-loss benchmark, or no price.
- **Evidence:** 37% of all catastrophe loss comes from one ZIP code, and 68% comes from one year. Six years can't support a rate. A real rate needs an actuary and a state filing.
- **Cost:** version 1's customer wanted help with pricing. This version answers a smaller question.

## 3. Leave satellite data out of the score

- **Options:** satellite score, FEMA plus satellite, or FEMA alone.
- **Evidence:** adding detections gave a small gain in one period that could be chance, and a worse ranking in the other.
- **Cost:** the score doesn't react to recent fires.

## 4. Cut the fire alert, and keep the feed as context

- **Options:** alert, labeled context, or no feed.
- **Evidence:** I set the pass mark first, at 70% of home-destroying fires flagged six hours before peak growth. The replay of 2018 to 2021 fires caught 27%.
- **Cost:** a visitor may still read the map as a warning. The page says "Context, not an alert" at the top.

## 5. Don't let the AI write numbers

- **Options:** AI writes freely, AI writes and a checker compares, or the app fills in every number.
- **Reason:** a checker can miss a wrong figure. The AI writes placeholders, and the app rejects any draft with a digit or a number word on its list. The app also writes the band, the action, and the next step, because a word list can't catch every kind of advice. A person still reads each memo.
- **Cost:** the AI can't compare two figures, so its sentences are plainer. The checks also reject some correct sentences, and then the app uses the template.

## 6. Keep the band cutoffs after two tests failed

- **Options:** move the cutoffs until the tests pass, or keep them and show the failures.
- **Reason:** cutoffs tuned to a few large fires would fit the past and say little about the next one.
- **Cost:** Paradise, the largest loss in the file, says "Check" and not "Refer."

## 7. Say "Can't score" when data is missing

- **Options:** show the lowest band, estimate from neighbors, or refer to a person.
- **Evidence:** an earlier house-risk prototype returned "Low" for a point in the Pacific Ocean. The 340 ZIP codes without a score hold 0.02% of insured value, so a manual review costs little.

## 8. Use a template when the AI isn't available

- **Options:** show an error, or write a standard memo.
- **Reason:** the app has to work without a key. A label on each memo says whether the AI or the template wrote it.

## 9. Freeze the scores

- **Options:** update the scores as data arrives, or fix them now.
- **Reason:** scores published before the state's next release can't be tuned to its losses. The test is fairer, not perfect: FEMA's December 2025 file could already reflect some fires from 2024 and 2025.

## 10. Leave one rule unused

- **Finding:** the "Check" action also covers a ZIP code in band 1 or 2 with parts in band 4 or 5. No ZIP code in this file meets that condition.
- **Decision:** keep the rule, because it was fixed before the build and a new FEMA file could trigger it.

## 11. Freeze again after a review found a wording error

- **Finding:** the first frozen file said that a ZIP code "ranks higher" than some share of the others, but it counted ties as lower. 102 ZIP codes with zero expected loss claimed to rank higher than 2% of the state.
- **Options:** leave the error in a file that isn't public yet, or correct it and freeze again.
- **Decision:** correct it, as version 2.0.1. No band, action, or loss changed. [Frozen scores](frozen-scores.md) records both versions.

## 12. Treat the memo limits as a courtesy, not a budget

- **Options:** store the counts in a database, pay for a machine that never stops, or keep the counts in memory.
- **Reason:** the app keeps them in memory, and a restart clears them. A spending limit on the key is the real protection, and it needs no extra service.
- **Cost:** after a restart, a visitor can draft more than five AI memos in an hour.

## 13. Freeze a third time after Codex found a tie split between two bands

- **Finding:** four ZIP codes sit in the same census tract and have the same expected loss, but two were in band 5 and two in band 4. The cause was a rounding difference in the last digit. The file also stretched the neighborhood range of 39 ZIP codes to include the ZIP code's own band.
- **Options:** explain the errors in the notes, or correct them and freeze again before anything is public.
- **Decision:** correct them, as version 2.0.2. 93262 and 93633 moved from band 5 to band 4. No action changed, and the cutoff shares stayed the same. The same tests still fail.

## 14. Treat a partial fire list as a failed call

- **Options:** show the fires that arrived, or show the last complete list with its time.
- **Reason:** a partial list can hide a fire, and the page would still say "live."
- **Cost:** the page shows older data more often.
