# Interview 04 — process owner on a six-developer team building with agents, 2026-12-11

- Issue: #32 (E01-T02b, A01′)
- Interviewee: not a software developer by background and has not done development for a long time. Joined, recently, a team that builds an internal platform at a large company; the application was already partly built when they joined. Their role in practice: tidying up how the team works (specifications, review, CI, agent guardrails).
- Team: six developers plus the interviewee. First interview in this series with someone working in a team.
- Format: ~20 min call, of which ~14 min interview; recorded, Polish. Paraphrased and translated by the interviewer. Audio quality good.
- Consent to a published note: not captured on the recording (recording started after the opening); confirmed by the interviewer (2026-12-11).
- Prior exposure: the interviewee had seen an early teaser of the idea before the call, so the answers are not from a fully naive respondent.
- Not covered: guide questions 7–9 as written (which rules CI is assumed to enforce, how they would know a check stopped running, the last time a rule turned out not to be enforced); what would make them not use such a tool; whether a test was added after a fix.

## Recent situation or task

- All code on the project is written with one coding agent (Claude Code), nothing else.
- The six developers do not have a classic engineering background; they started when vibe coding appeared and built their skills from there. They cope, but in the interviewee's view some technical foundations are weak.
- Nobody other than the author reads a change before it is deployed.
- There is no rule for approving agent-written changes, no review, and no shared way of working. Each developer works their own way.

## What they did, step by step

1. Asked for a case where an agent changed something the application was meant to guarantee, the interviewee could not give one. They joined after much of the application had been built and cannot yet verify such details.
2. What they did find, in an audit of their own: recurring process gaps. Code without documentation; a mandatory record of what was done (a spec or decision entry) missing; features added without matching entries in the requirements catalogue.
3. Why nothing caught these: nothing checked for them.
4. State of CI when they joined: it had never been green, and there were no pull requests at all. Nobody was looking at the failures.
5. What they did: started clearing the existing errors step by step.

## What they do now

- Most rules are, or will be, CI checks (for example that entries are not duplicated).
- Plans an audit of the project setup. Rules for the agent live in the agent instruction file and in several other places; sometimes they conflict, sometimes they are incomplete, and the interviewee sees this as a source of problems in the produced software.
- Plans guardrails in an agent instruction file so the recurring gaps are caught in future.
- Wants to enforce: work starts from a specification that is verified first; someone other than the author has an overview of a whole component and can review changes to it; a thorough review using a different family of models. None of this exists yet.

## How much of the diff they read

- Looks over how much has changed. Because they are still learning the project, they often cannot judge whether the changes are justified or necessary.
- Cannot verify newly written tests by reading them. Checks "at the logical level" instead, by talking to the model: does the test set cover the positive cases, the known negative ones and edge cases, and is what they wanted there.
- Says this is done by conversation with the model rather than by analysing the diff.
- Observes that the volume of AI-generated code makes it hard to read every line.

## What would tell a reviewer that a change touches something important

- Labels. If the project has a contract or "rules that should stay constant", changes touching them should be marked, for example with labels, as more important and higher risk to verify.
- The interviewee added that they were partly guessing here.

## What they explicitly did not care about

- Vulnerability updates and minor dependency bumps: if CI passes, no need to look closely.
- Schematic, repetitive, small changes in general.

## Verbatim quotes (translated from Polish)

- "It seems to me that at the moment nobody reads it."
- "We have no review at all [...] there is no standardised way of working, so every developer works the way they like."
- "When I joined, CI had never been green. There were no pull requests at all [...] nobody was even looking at it."
- "I try to verify it at the logical level, by talking to Claude [...] rather than actually analysing the diff."
- "If there are changes touching that, it should be marked somehow, for example with labels, as higher importance."
- "OK, listen, I'm guessing a bit."

## Reaction after the idea was described (weak evidence: opinion, after the pitch)

- Understood the "contract" part. Asked how this differs from defining such scenarios as tests in CI on GitHub.
- The interviewer answered that the point is the explicit link from each test to a specific promise. The interviewee did not say whether that answer convinced them.
- No statement about using or not using such a tool.

## Interviewer's remarks (kept separate from what was said)

- Case found: none. No promise of the application reported as broken by an agent. The gaps found were process gaps (missing documentation, missing records, missing requirements), not behaviour the application was meant to guarantee.
- D23 (violations that pass existing CI): not applicable here. CI was not green and was not being watched, so there was no trusted green signal to slip past. One line of the recording sounds like a confirmation that errors passed green tests and green CI; it is the interviewer's own summary, and the interviewee's next sentence says CI had never been green.
- Evidence for A01 (silent, costly breaks): none. Fourth outside interview without such a case.
- Evidence for A01′ / D28 (little diff reading): moderate for the reading part. Nobody reads changes, and the interviewee verifies by asking the model. The "trusts a green signal" part does not hold in this team: there was no green signal to trust.
- Target group: first team (seven people), but a team with no review, no pull requests and no working CI. It does not test A10 as written (teams with code review). It shows a different situation: a team below the baseline the tool assumes, since `check` in CI presupposes that CI is watched.
- New observation: agent rules scattered across several files, conflicting and incomplete. A single registry of promises would address a problem the interviewee named unprompted. This is the interviewer's reading, not the interviewee's statement.
- Labels for changes touching the contract match the existing contract-change design, but the interviewee had seen the teaser and said they were guessing. Treat as weak.
- The "how is this different from tests in CI" question is the second time the difference from ordinary CI tests was not obvious from the description. Worth an explicit answer in the README and on the site.
- A04 (gate fatigue): not covered.
- Lesson for the guide: say the consent sentence on the recording; when the interviewee joined an existing project, ask early for a case from any earlier project of their own; do not summarise an answer for the interviewee ("so the error passed green CI").
