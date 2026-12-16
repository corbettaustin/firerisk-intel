---
name: replit-feature-prompt
description: Turns one user story into a build prompt for Replit Agent or another coding agent, with limits and acceptance checks. Use when someone wants to build a feature with an AI builder, or when an AI builder keeps changing the wrong things.
---

# Replit feature prompt

Write a prompt for one feature. A good prompt says what to build, what to leave alone, and how to tell that it works.

## Ask first

- Which user story is this for?
- Which files or screens exist already?
- Where does the data come from, and what happens when it is missing?

## Template

```
Build one feature: [name].

Story: As a [role], I want [action] so that [result].

Data:
- Source: [file or API], with the fields [names].
- Use only this data. If a value is missing, show [message]. Never make up a value.

Screen:
- [What the user sees first]
- [What the user can do]

Leave these alone: [files, pages, or styles].

It is done when:
1. [Check that a person can do by hand]
2. [Check for missing or bad data]
3. [Check for a failed connection]
4. [Check on a phone, at 375 px wide]

Before you write code, list the files you will change and wait for my OK.
When you finish, tell me how to run each check and which ones you did not run.
```

## Rules

1. Ask for one feature in each prompt.
2. Name the data source. An AI builder that has no data often invents some.
3. Write checks that a person can do without reading code.
4. Never paste a key into a prompt. Put it in Replit's Secrets and give the prompt only its name.

## Check what comes back

- Run every check yourself. The agent's summary isn't proof.
- Pick three numbers on the screen and find them in the source.
- Break it on purpose: remove a value, or turn off the connection.

See [example.md](example.md) for a worked case.

Source: Rebuilt Dec 2026 from work I did in May 2026. The original was not saved as a skill.
