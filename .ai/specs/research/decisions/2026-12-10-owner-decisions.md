# Owner decisions after interview 3 — 2026-12-10

- Date, owner: 2026-12-10, project owner (cieyhomelab maintainer), written instruction to the `om-discover --refresh` session of 2026-12-10.
- Input: interview 3 for #32, `.ai/specs/research/interviews/2026-12-10-interview-03-practitioner.md`, read with interviews 1–2 (`2026-12-07-developer-01.md`, `2026-12-07-interview-02-developer.md`) and the owner's own case (`2026-12-09-owner-case-hardcoded-path.md`).

## D28 — The problem statement is reframed

- Decision: the working problem statement becomes: "People building with agents read little of the diff and trust a green signal (tests, automated or multi-model review) that does not show whether the product's promises still hold."
- Status of the claim: a hypothesis from three solo interviews (plus the owner's own case), not a validated finding. Tracked as A09.
- Links: D27 (a green `check` shows that rules are linked, not verified) and A08 (users may read a green `check` as "promises are protected"). The reframed problem is the same trust gap D27 and A08 describe for invariantly's own signal.
- Superseded, not deleted: the previous framing — developers working with agents have intended rules *silently broken* often and at enough cost to adopt a registry + gate (A01), and its reframing as rules a team *believes are enforced* that are not (A01′). Both rows stay in the brief with their history; A01 is marked not supported by the interviews so far.
- Why (owner): across three outside interviews no one described a silent, costly break of an intended rule; interviews 2 and 3 both showed a person reading little or none of the diff and trusting a signal that guarantees nothing (a green suite written by the agent; several models reviewing each other).
- Status: active (as the working framing; the claim itself is untested).

## A01 — status

- Three outside interviews; none reports a silent, costly break of an intended rule. Status: not supported by the interviews so far.

## A01′ — status

- Interview 3 added as indirect, weak-to-moderate evidence. Status: 3 of 3–5 outside interviews; the #32 minimum is reached; not validated for teams (all three interviewees work solo).

## A09 — assumption for the reframed problem

- Importance: high.
- Evidence: interviews 2 and 3 plus the owner's case.
- Smallest test: 1–2 more interviews with people on teams with code review, asking guide questions 7–9 before the idea is described.

## R1 — what the reframing changes

- The numeric minimum of #32 (3 interviews) is met; the team setting is untested. R1 is not marked passed.
- Whether R1 passes is an open owner question (Q16) with two readings: (a) the minimum is met, so R1 passes; (b) wait for the team interviews (A09's smallest test) before R1 passes.

## Interview guide

- Under "Before you start": say the consent sentence on the recording; ask questions 7–9 before describing the idea.
