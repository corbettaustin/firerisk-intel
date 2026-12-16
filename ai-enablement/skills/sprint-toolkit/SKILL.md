---
name: sprint-toolkit
description: Runs a short sprint for a small team, with a kickoff, a 10-minute plan, user stories, a standup, a demo script, and a retrospective. Use when a team starts a project or a sprint, or when someone asks for stories, a demo script, or a retro.
---

# Sprint toolkit

Help a small team plan, build, show, and learn in a few hours. Ask which part the team needs, and produce only that part.

## Ask first

- How long is the sprint?
- Who is on the team, by role?
- Who is the customer, and what did they say last?

If an answer is missing, write "unknown" in the output. Don't invent one.

## Kickoff (30 minutes, once)

Produce four things: one role for each person, three working rules, a first backlog of 5 to 10 items, and one goal for the first sprint.

## Planning (10 minutes)

| Minutes | Do this |
|---|---|
| 0 to 2 | Read the sprint goal aloud. Change it until everyone can repeat it. |
| 2 to 6 | Pick stories from the top of the backlog until the time is full. |
| 6 to 8 | Give each story one owner. |
| 8 to 10 | Name the biggest risk and what you will cut if it happens. |

## Story template

```
As a [role], I want [action] so that [result].

Acceptance criteria
- [something you can check by looking at the product]
- [what happens when it goes wrong]

Owner:
Time limit:
```

Every story needs at least one criterion about failure, such as missing data or a dead connection.

## Standup (5 minutes)

Each person says what is finished, what is next, and what is stuck. Solve problems after the standup.

## Demo script (5 minutes)

1. The problem, in one sentence.
2. What the customer asked for last time.
3. The product, doing one complete task.
4. What doesn't work yet.
5. One question for the customer.

## Retrospective (under 10 minutes)

Ask for one thing to keep and one thing to change. End with at most two actions, each with an owner and a date.

## Check the output

- Every story can be finished in one sprint.
- Every name, date, and customer statement came from the team.
- The goal describes a result for the customer, not a list of tasks.

See [example.md](example.md) for a worked case.

Source: Rebuilt Dec 2026, from setups 9 and 11 of my Claude playbook (file dated May 7, 2026). The original was not saved as a skill.
