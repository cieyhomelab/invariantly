# Owner decisions on the 0.1 target group — 2026-12-10

- Date, owner: 2026-12-10, project owner (cieyhomelab maintainer), written instruction to the second `om-discover --refresh` session of 2026-12-10. The owner gave the decisions as instructions; no further questions were asked.
- Input: the brief as refreshed earlier the same day (D28, A09, Q16), `.ai/specs/research/decisions/2026-12-10-owner-decisions.md`, and the three #32 interviews plus the owner's own case.

## D29 — The 0.1 target group is narrowed to solo builders

- Decision: the 0.1 target group is people building solo with AI coding agents.
- Why (owner): all first-hand evidence — the three outside interviews (#32) and the owner's own case — is from people working solo, and the owner has no access to teams with code review.
- Teams with code review move to a later goal, next to the post-R1 adoption goal (D26). They are not removed from the product's direction.
- Status: active.

## A09 — split into a solo part and a team part

- A09 (solo part): people building solo with AI coding agents read little of the diff and trust a green signal that does not show whether the product's promises still hold. Keeps the current evidence: interviews 2 and 3 and the owner's case.
- A10 (team part, new): the same holds for people on teams with code review. Untested; no first-hand evidence.
- A10's smallest test: guide questions 7–9 of `.ai/specs/research/interviews/interview-guide.md`, sent in writing to developer communities. Written answers count as weak evidence and cannot validate A10 on their own.

## Q16 — answered: R1 is judged on the solo target

- Verdict: release gate R1 passes for the solo target, with a stated caveat. The interviews show the behaviour (little reading of the diff, trust in a green signal), not willingness to adopt a registry and gate; adoption is measured after release (D26).
- Public wording must not claim the tool is validated for teams.

## Q07 — answered in full

- No further interview threshold is required for 0.1. Later accounts, including written answers, update the team assumption (A10) only.

## Owner answers to the session report, 2026-12-10 (later the same day)

- Q02: confirmed — it no longer holds R1 for the solo target (D29, Q16) and stays open as a question about adoption: the interviews show the behaviour, and nobody outside the project has yet described it as a problem they would adopt a tool for. It closes on evidence from first users after release.
- A10 importance: low for 0.1 (teams are a later goal, D29); to be raised when the team goal becomes current.

## Unchanged

- Building D15 step 2 still waits for #53 (D22).

## #53 — status of the open-mercato run

- The run on open-mercato stays a technical trial and gets no D18 or D25 verdict, because no maintainer review of a baseline is available for that repository.
- #53 needs a repository whose owner can review a baseline. #53 stays open.
- The run's own notes are not in this repository; this record states only the owner's ruling on it.
