# Interview 03 — AI-agent practitioner (consulting background), 2026-12-10

- Issue: #32 (E01-T02b, A01′)
- Interviewee: works at a consultancy, currently on a project in its discovery phase (development planned to start in March), so not building anything at work right now. Not a software developer by training; builds with agents on recent and private projects.
- Format: ~17 min call, of which ~10 min interview; recorded, Polish. Paraphrased and translated by the interviewer. Audio quality good.
- Consent to a published note: not captured on the recording; confirmed by the interviewer with the interviewee afterwards (2026-12-10).
- Not covered: guide questions 7–9 (which rules CI is assumed to enforce, how they would know a check stopped running, the last time a rule turned out not to be enforced). The idea was described before they could be asked.

## Recent situation or task

- Uses mainly Claude Code (earlier Windsurf), whatever the employer provides; privately also Codex.
- On recent projects agents wrote everything, "from architecture to tests".
- Is the only person who reads the code before deployment.

## What they did, step by step

1. Asked for a case where an agent changed something the application was meant to guarantee, the interviewee said it happened "quite often" on a quickly built mock-up for which they had written the requirements. They could not name one specific instance.
2. What changed: UI behaviour and the function of a button or similar; the agent did things that were not asked for.
3. How it was found: at once, by manual testing right after each change.
4. Cost: small; quick to fix. The project was not complex.
5. Why nothing caught it earlier, in their view: the agent harness was not configured for the project because the work was rushed.

## What they do now

- Would configure the harness per project before building: hooks and CI/CD checks on GitHub. Expects this to reduce such errors, not remove them.
- Asked where the rules for this are written down, pointed to the model vendor's published guidance, not to rules of their own project. Then noted that the newest guidance says to give models more freedom and fewer instructions, and that this contradicts what they had just said.
- On a private project runs a four-stage code review: the code produced by one agent is passed in turn to several other models, including weaker ones. Each stage finds something different, usually small.

## How much of the diff they read

- "I read hardly any of it." At first they tested the four-stage review to see whether it made sense; since then they assume its result is good enough and move on.

## What they explicitly did not care about

- Code quality and language best practices; does not know the languages well beyond basic syntax.

## Verbatim quotes (translated from Polish)

- "It happened quite often that it did something I did not want."
- "I read hardly any of it. [...] now I automatically assume it is good enough."
- "Every model, even the weakest ones, finds something different."

## Reaction after the idea was described (weak evidence: opinion, after the pitch)

- Expects technical debt to move to testing: everyone now produces code, but there are no more testers than before.
- "I think many people do what I do: they do not really test what was written, they just move on," and errors show up only once the change is live in the UI.
- Interested in looking at the project and possibly contributing.
- Not asked: what would make them not use such a tool.

## Interviewer's remarks (kept separate from what was said)

- Case found: partial. Deviation from the written requirements on a mock-up, found immediately by hand and cheap to fix. Not a silently broken rule, no delay, no real users or data.
- Current workaround: harness configuration (intended) and multi-model review (in use, private project).
- Evidence strength for A01 (silent, costly breaks): weak. Third outside interview without such a case.
- Evidence strength for A01′: weak to moderate, and indirect. The interviewee reads almost none of the diff and trusts a non-deterministic signal (several models reviewing each other) after an initial spot-check. Same pattern as interview 02 (trust in a green suite written by the agent). Nothing was reported as believed-enforced and found unenforced, and questions 7–9 were not asked.
- Target group: solo work again, no team with review, no application with real users. Does not test the "teams" part of A01′.
- A04 (gate fatigue): not covered. The contradiction the interviewee noticed (more configuration vs. giving models more freedom) is a hint that appetite for extra rules may be limited.
- Lesson for the guide: say the consent sentence on the recording; ask questions 7–9 before describing the idea; ask the "what would make you not use it" question after.
