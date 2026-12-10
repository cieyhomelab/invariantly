# Owner decisions after the blind A02 run on a second repository — 2026-12-10

- Date, owner: 2026-12-10, project owner (cieyhomelab maintainer), written instruction to the third `om-discover --refresh` session of 2026-12-10. The owner gave the decisions as instructions; no further questions were asked.
- Input: `.ai/specs/research/2026-12-10-a02-blind-second-repo.md` (#53), the two Pilot A run notes (#11), and the brief as refreshed earlier the same day (D29).

## A02 — result across two repositories

- 79% strict coverage on the repository the prompt was tuned on (Pilot A, run 2), 60% on the second (invariantly at 45fcf2d, prompt v2 unchanged).
- Status: partly supported — agents find most but not all owner rules, with low noise.

## D30 — build the propose part of 0.1 as a draft registry the owner completes

- Decision: build the propose part of 0.1 (D15 step 2), positioned as a draft registry the owner completes, not a complete registry.
- Supersedes the "continue" reading of D18 for step 2 (Pilot A run 2) and resolves D22 (#53 has run and is judged).
- Why (owner): two blind tests show 60–80% coverage with 4–10% noise; the missing rules must come from a person, and R07 already requires human approval of rules derived from code.
- Limit: no third re-test is planned, because no further repository with an owner-reviewed baseline is available. The D18 40–69% branch (one prompt iteration, then one re-test) cannot be completed: the one iteration was used between runs 1 and 2 on Pilot A.
- Status: active.

## Prompt change for the first real use (not yet tested)

- Add a review lens for interface contracts: exit codes, output formats, completeness of reports.
- Remove "purely technical" from the drop list for developer tools.
- Reason: both models missed the two interface-contract rules on the second repository (INV-02, INV-04), and prompt v2 tells the model to drop anything "purely technical".

## D23 value metric — first evidence, anecdotal

- The blind proposals pointed at gaps that green CI did not catch; two were confirmed by reading the code and filed as #61 (rule ids can be reused although the docs promise they never are) and #62 (`check --base` reads pytest configuration from the working directory, not from the compared commits).
- Anecdotal: found while scoring a coverage test, not by the tool and not in a seeded-violation experiment.

## D25 — not measured

- Proposal acceptance was not measured in the #53 run; it stays open for the first real use.

## Readiness

- Building D15 step 2 no longer waits for #53. Release still follows R1 as currently recorded.
- #53 is closed as completed. The open-mercato run stays a technical trial with no verdict.
