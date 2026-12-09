Update 2026-12-09: the owner now has a case — see 2026-12-09-owner-case-hardcoded-path.md.

# Interview — project owner, 2026-12-05

- Tag: `[INTERVIEW]` project owner, written answer (E01-T01, Q01)
- Role: project owner; builds applications mostly with AI coding agents.
- Question asked: the last real case, in Pilot A or any other project, where an agent broke or nearly broke a promise the application is meant to keep (even without a registry).

- Recent situation or task the person described: none. The owner reported **no such case**.
- What they did, step by step: not applicable; no case was described.
- What worked, what did not, and any consequences they described: none described.
- Other approaches they tried and how those worked: not described.
- The outcome they were trying to achieve and what happened: not described.
- Verbatim quotes worth keeping (mark each as quote): none.
- What they explicitly did not care about: not stated.
- Interviewer's own remarks (kept separate from what was said):
  - A01 gets no support from the owner's own experience. The belief that agents silently break promises often enough to adopt a tool is, today, not grounded in an observed case.
  - "No case" has more than one reading, and this note cannot tell them apart:
    1. it does not happen often in the owner's projects;
    2. current safeguards (tests, review, agent instructions) catch it;
    3. it happened unnoticed, because nothing records the promises or checks them. This is the case invariantly is meant to expose, and it cannot be ruled out without a registry.
  - Consequence: E01-T02 (interviews outside the project) becomes the main evidence for A01. The pilot itself can also produce evidence once `check` runs: count contract-change events and caught violations during the pilot month (A04, D18).
