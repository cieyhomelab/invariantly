# E01-T05 follow-up (#53): blind A02 on a second repository

[DATA] 2026-12-10. Pre-registered on #53 before the run. Scoring as in #11: found / partial 0.5 / missed, one proposal covers at most one baseline rule, labels shuffled after both runs finished, judged under D18 on claude.

## Setup
- Repository: invariantly-dev/invariantly at 45fcf2d, whole repository.
- Baseline: the 10 approved rules in `invariants.yaml` at that commit.
- Prompt: v2, unchanged from run 2 on Pilot A.
- Removed from the copy: git history, `invariants.yaml`, `.ai/`, `AGENTS.md`, `CODE_REVIEW.md`, `[INV-NN]` markers in test names, rule references in comments and `BACKWARD_COMPATIBILITY.md`.

## Results

| | Model 1: claude (runner for 0.1) | Model 2: codex |
|---|---|---|
| Proposals | 30 | 24 |
| Found / partial / missed | 5 / 2 / 3 | 4 / 4 / 2 |
| Coverage (strict) | 60% | 60% |
| Range across disputed cells | 50–70% | 50–70% |
| Extra worth keeping | 13 | 11 |
| Noise | 10% | 4% |
| Source: documented / code-only | 28 / 2 | 17 / 7 |

Same-family gap: 0 pp.
Missed by both models: INV-02 (report every missing field in one run) and INV-04 (`validate` exit codes). Both are interface contracts; prompt v2 tells the model to drop anything "purely technical".
D25 (proposals accepted without substantial rewrite): not measured in this run.

## Gaps the proposals pointed at (`enforced_today: no` or `partly`)
Two were confirmed by reading the code:
1. The docs promise that a rule id is never reused (`docs/format.md`, `BACKWARD_COMPATIBILITY.md`); nothing checks it. Raised by both models independently.
2. `check --base` reads the pytest configuration from the working directory, not from the compared commits (`packages/cli/src/base.ts`), so guards switched off through a configuration change are not reported as a contract change.
Not yet confirmed: a count comparison may miss a removed guarding test offset by a new marker; `status: approved` needs no trace of human acceptance; the CLI's dependencies can move within their ranges under a pinned Action version.

## Reading under D18
60% with 10% noise falls in the 40–69% band (one prompt iteration and one re-test). The one iteration was already used between runs 1 and 2 on Pilot A, and no third repository with an owner-reviewed baseline is available. Across both repositories: 79% on the repository the prompt was tuned on, 60% on this one.

## Limits
- 10 baseline rules: each cell is worth 10 pp.
- The baseline was partly drafted by an agent; the repository is public and small; README and docs state several rules in prose.
- Scoring was done by a model of the claude family and was not fully blind (output style hinted at the label); the key was opened after scoring.
- The earlier open-mercato run stays a technical trial with no verdict (no maintainer review available).
