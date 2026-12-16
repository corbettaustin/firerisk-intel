# Product brief

Written Dec 16, 2026.

## Problem

An underwriter has to decide which policies in a portfolio need a closer look for wildfire. Insurers have their own fire scores. A second, independent view from public data could show where those scores and the public record disagree.

The problem comes from the May 2026 class project. After the second sprint, the customer steered the team toward insurance. Version 1 answered with a price calculator, and its data was wrong.

## Who it is for

- **Designed for:** an underwriting analyst who reviews California homeowners policies.
- **Not yet known:** whether analysts want it. I have done no interviews and no user tests.

## What it does

1. **Portfolio check:** sorts a list of ZIP codes by how urgently each one needs review.
2. **ZIP page:** gives the band, the action, the reasons, and the past losses, and drafts a referral memo.
3. **Live fires:** shows NASA's current fire outlines as context.
4. **Evidence and decisions:** shows every test, including the failed ones.

## What it doesn't do

It doesn't set prices, score houses, predict fires, or send alerts. Each one was considered and left out, and the [decision log](decision-log.md) says why.

## How to tell if it works

| Question | Measure | Status |
|---|---|---|
| Is the data right? | Totals equal the state's totals | Met |
| Does the ranking hold up? | Gini at or above insurers' 2020 fire score, on 2021 to 2023 losses. This test looks back. | Met: 0.73 against 0.69. Over 2019 to 2023, it was slightly behind, at 0.56 against 0.59. |
| Will it hold up on new losses? | The same test on 2024 and 2025 losses | Waiting for the state's next file |
| Can a visitor understand it in a minute? | No measure yet | Open risk |

## Biggest risks

- A few fires drive the result. One year, 2018, holds 68% of the catastrophe loss.
- FEMA's file is newer than the test years, so it may contain hindsight.
- The rule casts a wide net. It sends 58% of California ZIP codes for a closer look.

## What comes next

1. Put the app in front of two or three underwriters and watch them use it.
2. Score the frozen file against the state's next release.
3. Test whether Forest Service burn maps improve the ranking.
