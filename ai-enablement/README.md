# AI enablement

Four Claude skills that help a small team plan, clean data, and build with AI. I rebuilt them in December 2026 from work I did in May 2026.

## Where they came from

In May 2026, I was on a five-person class team that built a wildfire insurance prototype in three days. I wrote a playbook of 21 ready-to-use Claude setups and shared it with my teammates. I also coached teammates on using AI in the work they already owned.

| What | Who it was for | Source |
|---|---|---|
| Playbook of 21 setups, shared with the team | My teammates | Playbook file dated May 7, 2026. Sharing it is from my own account. |
| Planning, time limits, and what to build first | The scrum master and the product lead | My own account. The messages were not saved. |
| Cleaning files that were too large to clean by hand | Teammates who worked with data | My own account. The messages were not saved. |
| The four skills in this folder | Any small team | Rebuilt Dec 2026 |

The playbook isn't published here, because it includes course details. I have no measurements of time saved, so I make no claim about it. I also have no record of who used the playbook.

## The skills

| Skill | Use it when |
|---|---|
| [`sprint-toolkit`](skills/sprint-toolkit/SKILL.md) | The team needs a plan, stories, a demo script, or a retrospective |
| [`customer-feedback-loop`](skills/customer-feedback-loop/SKILL.md) | A customer gave feedback and the backlog has to change |
| [`dataset-cleaning-check`](skills/dataset-cleaning-check/SKILL.md) | Someone is about to use a new or combined data file |
| [`replit-feature-prompt`](skills/replit-feature-prompt/SKILL.md) | A user story is ready to build with an AI builder |

To install one, copy its folder into `.claude/skills/` in your project. Claude Code then uses it when a request matches.

## How to check AI output

1. **Trace three numbers.** Pick three figures and find each one in the source.
2. **Compare the total.** Match it with the source's own total.
3. **Ask what is missing.** Have the AI list what it didn't check.
4. **Break it.** Try a blank value, a wrong file, and a lost connection.
5. **Name the person.** Someone on the team signs off, and it isn't the AI.

Check 2 would have caught the error in version 1, which counted five of its 11 years twice. The team missed it in May, and I found it in December.
