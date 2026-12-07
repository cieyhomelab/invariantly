# Interview 02 — software developer, 2026-12-07

- Issue: #32 (E01-T02b, A01′)
- Interviewee: software developer working solo on their own projects (not building for a client at the moment).
- Format: ~5 min call, recorded with consent, Polish. Paraphrased and translated by the interviewer.
- **Recording quality: poor.** The connection was bad, so the interviewer repeated each answer back to confirm it. Where the interviewee's own words were not captured, the points below rely on those confirmed repetitions and are marked *(confirmed by repetition)*.

## Recent situation or task

- Builds alone; agents write about 98% of the code. The first answer was 90%, then corrected to 98% *(confirmed by repetition)*.
- Is the only person reviewing changes before deployment *(confirmed by repetition)*.

## What they did, step by step

1. Asked about a case where an agent changed something the application was meant to deliver, the interviewee described the agent adding a functionality that was not planned, together with tests for it.
2. It was noticed only when checking the finished result after a long agent run.
3. Fix: the task was rerun from the start with better acceptance criteria *(confirmed by repetition)*.

## What worked, what did not, consequences

- Did not work: the test suite was green, because the agent had also written tests for the unplanned functionality.
- Cost: time (a long run, then a full rerun). Whether there were other costs was asked, but the answer was not captured.

## Verbatim quotes (translated from Polish)

- Quote: "90% agents." (later corrected to 98%)
- Quote: "Tests too, completely, but some functionality that was not planned."

## What they explicitly did not care about

- Does not look at parts of the code as long as tests pass; only when tests fail does it get attention *(confirmed by repetition)*.

## Reaction after the idea was described

- The idea was not described in this conversation.

## Interviewer's remarks (kept separate from what was said)

- Case found: partial. Scope creep (unplanned functionality plus its own tests), not a broken intended rule.
- Cost described: time.
- Current workaround: reviews the finished result alone; reruns with better acceptance criteria.
- Evidence strength for A01′: weak to moderate. The interviewee relies on tests as the only signal, and tests written by the same agent validated whatever the agent built, so a green suite did not show that the change went beyond the plan. No intended rule was reported broken.
- Data quality: low audio; key points confirmed by repetition during the call.
- Lesson for the guide: check the connection and recorder before starting; ask the case as a sequence (what changed, what was expected, when and how it was found, what it cost, how it was fixed).
