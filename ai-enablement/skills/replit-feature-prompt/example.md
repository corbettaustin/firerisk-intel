# Example: a prompt for the portfolio check

I wrote this example in December 2026. I built version 2 with Claude Code and not with Replit Agent, so this prompt hasn't been run on Replit. The story and the checks are the real ones for that screen.

```
Build one feature: portfolio check.

Story: As an underwriting analyst, I want to see which ZIP codes in a portfolio
need a closer look so that I spend time where it matters.

Data:
- Source: data/scores_v2.json, with the fields zip, county, band, action, and mainReason.
- Sample list: data/sample_portfolio.json. Label it "Sample portfolio, made-up values."
- Use only this data. If a ZIP code has no band, show "Can't score, refer."
  Never show "Low" for missing data.

Screen:
- First line: "[n] of [total] ZIP codes need a closer look."
- A table that sorts by any column and filters by action.
- A box that accepts a CSV file with the headings zip and insured_value.

Leave these alone: the ZIP page, the live fire page, and everything in data/.

It is done when:
1. The page opens with 40 sample ZIP codes already loaded.
2. A CSV row with a four-digit ZIP code shows a message that names the row.
3. A CSV file with the wrong headings changes nothing in the table.
4. The table reads well on a phone, at 375 px wide.

Before you write code, list the files you will change and wait for my OK.
When you finish, tell me how to run each check and which ones you did not run.
```

## Why it is written this way

- **The "never" line** comes from an earlier prototype that returned "Low" for a point in the ocean.
- **Check 3** protects the user's work. A bad file shouldn't wipe out a good list.
- **The sample label** keeps made-up values from passing as real ones.
