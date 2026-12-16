# FireRisk Intel

An underwriter with hundreds of California ZIP codes can't study them all for wildfire. FireRisk Intel ranks each ZIP code from public data, so the underwriter knows which to review first. It shows the reason behind each rank, and it shows the tests that failed. It doesn't set prices.

**Open the app:** [firerisk-intel.replit.app](https://firerisk-intel.replit.app)

![The portfolio check. It says that 19 of 40 ZIP codes need a closer look, then lists them with a band, an action, and a reason.](docs/images/portfolio-check.png)

The app is designed for underwriters. No underwriter has been interviewed, and none has used it.

## Why version 2 exists

Version 1 was a five-person class project in May 2026. It showed 283,567 satellite fire detections. I went back to the raw files in December and found 205,057. Version 1 had counted five of its 11 years twice, which overstated the total by 38%. It also gave each detection a made-up dollar loss and turned that into a price.

Version 2 replaces the math. It ranks ZIP codes with a public FEMA score, and it checks that ranking against losses that insurers reported to the state.

## What the tests found

| Test | Result |
|---|---|
| Totals match the state's published totals, for every year across 10 measures | Pass |
| Ranks past losses, 2021 to 2023, at least as well as insurers' own fire scores | Pass: 0.73 against 0.69, and the ranges overlap |
| The same test over a longer period, 2019 to 2023 | Slightly behind: 0.56 against 0.59, and the ranges overlap |
| Loss rises with each band | Pass in both periods |
| Band order holds when any one of the ten largest losses is removed | **Fail:** breaks for 2 of 10 |
| Paradise, the largest loss in the file, is in a high band | **Miss:** band 3 of 5 |
| A live-fire alert flags 70% of home-destroying fires in time | **Fail:** 27%, so I cut the alert |

The ranking measure is the Gini coefficient, where 0 is random and 1 is perfect. The score doesn't beat insurers: premium per dollar insured ranked losses better, at 0.83. The test also looks back: FEMA's file is newer than the loss years, so it may contain hindsight. The [frozen scores](docs/frozen-scores.md) allow a fairer test when the state publishes new losses. See [test results](docs/test-results.md) for the rest.

## Run the app

You need [Node.js](https://nodejs.org) 24 (24.15 or later) or 22 (22.22.2 or later). The data is in the repository, and no key is needed.

```
npm ci
npm run build
npm start
```

Open http://localhost:5000. To run the tests, use `npm test`.

### Turn on the AI memo (optional)

Without a key, the app writes each memo from a template. To use AI, copy `.env.example` to `.env` and add an Anthropic API key. On Replit, add `ANTHROPIC_API_KEY` as a secret instead. The AI writes only the explanation, with placeholders. The app writes the band, the action, and the next step, and it fills in every number. Limits are five AI memos per visitor each hour and 100 per day.

The app keeps those counts in memory, so a restart clears them. Before you add a key to a public app, set a monthly spending limit for it in the Claude Console. That limit is the one that holds.

To test the AI version on 20 ZIP codes, run `npm run memo:test -- --ai`.

### Run it on Replit

Import the repository. The `.replit` file sets the run and publish commands. When you publish, set the maximum to one machine, because each machine keeps its own memo counts.

## Rebuild the data

You need Python 3.11 or later and about 120 MB of space.

```
pip install -r pipeline/requirements.txt
python pipeline/fetch_data.py raw
python pipeline/build.py --raw raw
python -m pytest pipeline/tests
```

The build stops if a total differs from the state's published total. It takes about two minutes.

| Source | Used for |
|---|---|
| [California Department of Insurance](https://www.insurance.ca.gov/01-consumers/200-wrr/WildfireRiskInfoRpt.cfm), 2018 to 2023 | Insured value, premium, losses, and insurers' fire scores |
| [FEMA National Risk Index](https://services.arcgis.com/XG15cJAlne2vxtgt/arcgis/rest/services/National_Risk_Index_Census_Tracts/FeatureServer), December 2025 | Expected wildfire loss |
| [Census ZIP-to-tract file](https://www2.census.gov/geo/docs/maps-data/data/rel2020/zcta520/tab20_zcta520_tract20_natl.txt) and [ZIP shapes](https://www2.census.gov/geo/tiger/GENZ2020/shp/cb_2020_us_zcta520_500k.zip), 2020 | Joining tracts to ZIP codes, and the map |
| NASA FEDS fire outlines, from the public OpenVEDA API | The live fire page only. It never changes a score. |

## Find your way around

| Folder | Contents |
|---|---|
| `src/`, `server/`, and `shared/` | The four screens, the Express server, and the code that both use |
| `pipeline/` | The Python build and its tests |
| `data/` | The JSON files that the app reads, including the [frozen scores](docs/frozen-scores.md) |
| `evidence/` | Test scripts and raw results. The test results on the app's evidence page come from here. |
| `docs/` | The [brief](docs/brief.md), [decision log](docs/decision-log.md), [test results](docs/test-results.md), and [video script](docs/video-script.md) |
| `ai-enablement/` | Four reusable [Claude skills](ai-enablement/README.md), rebuilt from my May 2026 work |

The scripts in `evidence/scripts/` are a record of the tests. They need large downloads that aren't in this repository.

## Credits

Version 1 was built by a team of five in May 2026. Version 2 is my solo work, built in December 2026 with AI tools. Claude Code wrote most of the code and the first drafts of the documents. The [decision log](docs/decision-log.md) covers the choices behind them.

Corbett Austin
