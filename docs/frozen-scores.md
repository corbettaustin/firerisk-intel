# Frozen scores

I froze these scores on Dec 16, 2026, so that I can't change them after the state publishes new losses. FEMA's December 2025 file could already reflect some fires from 2024 and 2025, so a good result won't rule out hindsight.

| Item | Value |
|---|---|
| File | [`data/scores_v2.json`](../data/scores_v2.json) |
| Version | 2.0.2 |
| SHA-256 | `f071e6efdfd6f4662f8cc5ca064672204fe218e5a42ae89e79d47b6df3902ba6` |
| Public since | Dec 16, 2026, on [GitHub](https://github.com/corbettaustin/firerisk-intel) |
| Losses in the file | 2018 to 2023 |
| Next check | The state's next release, which should add losses from 2024 and 2025 |

SHA-256 is a fingerprint of a file. If one character changes, the fingerprint changes.

## Earlier versions

I froze two earlier versions the same day, before anything was public. Reviews found errors in both. All three files are in the Git history.

| Version | What was wrong | What the next version changed | SHA-256 |
|---|---|---|---|
| 2.0.0 | The text counted tied ZIP codes as lower. | The wording, and more digits in the rates. No band, action, or loss changed. | `282076c1eae2767a00d7b73185e24d58543ce63def71ce73fe40fec0e8affa32` |
| 2.0.1 | Four ZIP codes with the same rate were split between bands 4 and 5, and 39 neighborhood ranges were too wide. | 93262 and 93633 moved from band 5 to band 4, and the ranges were corrected. No action or loss changed. | `5021d5750e2ffce7c2d08f12dcd7c36010cf89ce82b0fceb3b229ae01558536e` |

## Check the file yourself

Run `npm run freeze:check`. Or compare the hash with your own tool:

- Windows: `Get-FileHash data/scores_v2.json`
- macOS: `shasum -a 256 data/scores_v2.json`
- Linux: `sha256sum data/scores_v2.json`

## How to test the scores later

1. Download the state's new file and confirm that its totals match the published totals.
2. Add up catastrophe fire and smoke loss for 2024 and 2025 by ZIP code.
3. Compute the Gini coefficient for these scores and for the insurers' average fire score, on the same ZIP codes.
4. Compute loss per $1,000 insured for each band.
5. Publish the result, whether it passes or fails. The pass mark is a Gini at or above the insurers' score.

GitHub's record of when this repository went public lets other people check the date. The hash shows that the file hasn't changed. It doesn't show when I wrote it.
