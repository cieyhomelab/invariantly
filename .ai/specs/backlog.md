# Backlogs

## .ai/specs/product-brief.md
Backlog source: .ai/specs/product-brief.md
Last filed: 2026-12-05
Filed in two runs on 2026-12-05: E01 as the research backlog (Problems and Target group rest on `[ASSUMPTION]`); E02 as the delivery backlog for D15 step 1 only, after the owner answered Q03–Q06 (D15–D18). D15 steps 2–4 are held until the A02 result (#11).

| Id | Issue | Title | Epic | Depends on | Adopted |
|---|---|---|---|---|---|
| E01 | [#6](https://github.com/cieyhomelab/invariantly/issues/6) | Discovery | — | — | no |
| E01-T01 | [#7](https://github.com/cieyhomelab/invariantly/issues/7) | Find out from the project owner the last real case of an agent breaking a promise (Q01) | #6 | — | no |
| E01-T02 | [#8](https://github.com/cieyhomelab/invariantly/issues/8) | Find out from developers outside the project whether agents silently break their rules (Q02) | #6 | — | no |
| E01-T03 | [#9](https://github.com/cieyhomelab/invariantly/issues/9) | Find out what the five named comparable tools actually do (A03) | #6 | — | no |
| E01-T04 | [#10](https://github.com/cieyhomelab/invariantly/issues/10) | Owner review of the 18 agent-proposed Pilot A rules as the A02 baseline (D15 step 0a) | #6 | — | no |
| E01-T05 | [#11](https://github.com/cieyhomelab/invariantly/issues/11) | Blind rule proposals by two models compared with the baseline (D15 step 0b) | #6 | E01-T04 (#10) | no |
| E02 | [#12](https://github.com/cieyhomelab/invariantly/issues/12) | Deterministic checker: check, marker collection and GitHub Action | — | — | no |
| E02-S01 | [#13](https://github.com/cieyhomelab/invariantly/issues/13) | A maintainer runs check on a vitest repo and sees rules without an active test and markers naming unknown rules | #12 | — | no |
| E02-S02 | [#14](https://github.com/cieyhomelab/invariantly/issues/14) | check reads pytest invariant markers without running Python | #12 | E02-S01 (#13) | no |
| E02-S03 | [#15](https://github.com/cieyhomelab/invariantly/issues/15) | check --base reports a contract-change and its reasons | #12 | E02-S01 (#13) | no |
| E02-S04 | [#16](https://github.com/cieyhomelab/invariantly/issues/16) | A GitHub Action runs check on every pull request without AI | #12 | E02-S02 (#14), E02-S03 (#15) | no |
| E02-S05 | [#17](https://github.com/cieyhomelab/invariantly/issues/17) | invariantly's own CI runs the check Action on its rules | #12 | E02-S04 (#16) | no |

Reserved ids: E01, E01-T01 … E01-T05, E02, E02-S01 … E02-S05. The next epic for this source is E03.
