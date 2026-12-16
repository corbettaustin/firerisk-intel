# Frozen scores

I froze these scores on Dec 16, 2026, so that later losses can prove them right or wrong.

| Item | Value |
|---|---|
| File | [`data/scores_v2.json`](../data/scores_v2.json) |
| Version | 2.0.1 |
| SHA-256 | `5021d5750e2ffce7c2d08f12dcd7c36010cf89ce82b0fceb3b229ae01558536e` |
| Losses in the file | 2018 to 2023 |
| Next check | The state's next release, which should add losses from 2024 and 2025 |

SHA-256 is a fingerprint of a file. If one character changes, the fingerprint changes.

## Earlier version

I froze version 2.0.0 earlier the same day, before anything was public. A review then found that its text counted tied ZIP codes as lower, so 2.0.1 replaced it. The bands, actions, and losses are identical. The expected-loss rates are the same values with more digits. The hash of 2.0.0 was `282076c1eae2767a00d7b73185e24d58543ce63def71ce73fe40fec0e8affa32`, and the file is in the Git history.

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

Publishing this repository before the state's next release is what lets other people check the date. The hash shows that the file hasn't changed. It doesn't show when I wrote it.
