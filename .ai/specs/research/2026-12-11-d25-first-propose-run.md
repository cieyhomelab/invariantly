# E03-T01 (#72): D25 at the first real use of `invariantly propose`

[DATA] 2026-12-11. Numbers only: the measured repository is private, so this note carries no rule texts, no file paths and no repository, product or company names from it.

## What
- First real use of `invariantly propose` on a private repository with an owner (Pilot A), 2026-12-11.
- Built from main at 3ceb038, run by the owner on the owner's own machine with the owner's own `claude` CLI, never in CI.
- The repository had no registry, so the prompt was `candidates-v3+529e7e6776cd` without the registry addendum.

## Run
- Exit 0; one agent.
- The only change in the repository was the new `invariants.proposed.yaml`.
- The draft passed `invariantly validate`.

## Draft: 57 rules

| Lens | Documented (status `proposed`) | Inferred from code (status `to-confirm`) | Total |
|---|---|---|---|
| 1 | 6 | 0 | 6 |
| 2 | 3 | 6 | 9 |
| 3 | 4 | 7 | 11 |
| 4 | 9 | 1 | 10 |
| 5 | 2 | 7 | 9 |
| 6 | 3 | 4 | 7 |
| 7 | 5 | 0 | 5 |
| **Total** | **32** | **25** | **57** |

## Owner review outcome

| Outcome | Rules |
|---|---|
| Accepted without substantial rewrite | 41 |
| Accepted after rewrite | 14 |
| Rejected | 2 |
| **Total** | **57** |

## D25
- 41 of 57 = 71.9% accepted without substantial rewrite, each with a source.
- Target (at least 70%) met, by a margin of one rule.
- Source: 57 of 57 rules carry a source as given in the draft. The cited evidence was not checked line by line.

## Rules the owner had to add by hand: 3
All three were already in the owner's earlier reviewed baseline. One of them describes behaviour the application does not enforce today, so it could not be found from the repository.

## Informal comparison with the A02 baseline (not part of D25)
Scored by the assistant, not blind, against the owner's 17-rule baseline from A02: 12 covered in full, 3 in part, 2 missed = 79%. For reference, A02 run 2 with prompt v2 on the same repository was 79% (11 / 5 / 1).

## Observation
25 of the 32 rules labelled documented name a code file as their source. The label comes from the agent; the tool does not verify it.

## Method and limits
- One repository, one run.
- The repository of the tool's author, and the same repository on which prompt v2 was tuned.
- The per-rule assessment was prepared with the help of two AI assistants and then approved by the owner; it was not an unaided review.
- Rule texts and the assessment sheet stay private.

## Reading
Per D25 and Q11 the target is met on first use. The 2 rejected and 14 rewritten rules are the input for any later prompt work. No change to `propose` or its prompt follows from this note alone.
