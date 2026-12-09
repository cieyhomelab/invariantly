# Owner's own case — agent hard-coded a local path in a shared skill, 2026-12-09

- Related: Q01 (owner's last case), A01 / A01′. **Not a #32 interview:** the person answering is the project owner, not a developer outside the project. It does not count toward the 3–5 interviews or answer Q02.
- Format: owner answering the interview guide questions aloud (~5 min), recorded, Polish. Paraphrased and translated.
- Update to `2026-12-05-owner-last-case.md`, where the owner reported no case. This case happened after that note was written.

## Situation

- The owner builds apps for themself, currently invariantly. Nobody else reads changes before deployment; the owner reads the PRs.
- Recently the owner had an agent write a skill that generates designs based on a design system (a Storybook) prepared for a client. The skill was meant to be generic and used by several people.

## What happened

1. The agent hard-coded a path to the owner's local disk into the skill. It assumed, without saying so, that the skill would only ever be used locally.
2. The skill worked, so nothing signalled a problem. The owner noticed the path by chance while reviewing the skill's files: "hard to catch without reading the whole output."
3. Fix: the owner had the agent rewrite the whole skill without the hard-coded path, then checked every file and tested the skill.
4. Cost: time only.
5. Prevention: the owner added a rule to the agent's lessons file — anything it writes must be generic, not for one place only, and must not hard-code paths to the local machine. Such rules are usually also written into CLAUDE.md and AGENTS.md.

## What hurts most (owner's words, paraphrased)

- Rules that say "this must be generic and usable by many people" that the agent does not take into account. The change was silent: the agent's assumption was never stated.

## Current practice

- Notices important changes only by reading the PR diff; before the PR opens, the agent works alone.
- Does not watch low-importance tasks (e.g. documentation updates) — checks them in the PR.
- For important tasks, does not run the agent fully automatically: the agent stops when questions come up (human in the loop).

## Interviewer's remarks

- Case found: yes, first-hand, from the owner. An intended rule ("skills are generic; no local paths") existed only in the owner's head, was broken silently, passed the only check (the skill worked) and was caught by chance in review.
- Cost: time.
- Workaround after the fact: the rule was written into the lessons file, CLAUDE.md and AGENTS.md — i.e. as an instruction to the agent, which nothing checks deterministically. This is the A01′ pattern: a rule now believed to be enforced, enforced only by the agent reading it.
- Relevance to invariantly: the rule is checkable deterministically (e.g. a test that fails when a skill file contains an absolute local path), so it is a good worked example of a registry rule with a bound test.
- Evidence limits: owner's own account, so it supports A01 for the owner and the A01′ mechanism, but says nothing about other developers (Q02 stays open; #32 still needs at least one more outside interview).
