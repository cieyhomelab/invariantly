# Owner decisions from two external reviews — 2026-12-09

- Date, owner: 2026-12-09, project owner (cieyhomelab maintainer), written instruction to the `om-discover --refresh` session of 2026-12-09.
- Origin: two reviews of the product brief written by other AI models on 2026-12-09. The reviews themselves are not stored in this repository. The owner accepted only the six points below; nothing else in the reviews enters the brief. The points began as the reviewers' suggestions. The owner's acceptance makes them decisions or targets. It does not make them evidence, and none of the numbers below is a measurement.

## D23 — Value metric and provisional pilot targets

- Decision: the brief's value metric is "catches promise violations that pass existing CI".
- Provisional pilot targets, chosen by the owner and not measured. No baseline exists for any of them:
  - seeded-violation detection ≥70% on a held-out set prepared independently of the generating agent;
  - every supported weakening case (removed rule, removed test marker, added skip, contract change) detected;
  - false alarms ≤5% of rule-preserving PRs;
  - time from install to the first approved rule with a working test ≤30 min;
  - maintenance median ≤15 min/week per repository.
- For `check` (the "check only" part of 0.1, D15 step 1), success is reliable rule-to-test linking, detection of removed safeguards, and a useful contract-change report. Bug detection beyond that is judged only once `analyze`/`generate` exist.
- Owner's wording: "For 0.1 (check only)". The session recorded it as the check-only part of 0.1. It does not narrow 0.1 (D04, D15 and D18 are unchanged). The owner can correct this reading.
- Not stated: a rationale, a review date, which metric is primary.
- Owner's answers, 2026-12-09 (brief Q10, Q12, Q13):
  - Q10: it is the check-only part of 0.1; 0.1 is not narrowed.
  - Q12: the seeded-violation target waits for `analyze`/`generate`; the check-only pilot is judged on weakening cases, linking and the contract-change report.
  - Q13: the ≥70% target is scored only on the violations produced by the other model; owner-made violations are reported separately as supporting data.
- Status: active (targets are provisional).

## D24 — Pivot signal in Kill criteria

- Decision: add a pivot signal. The registry is maintained, but the tool finds nothing beyond normal CI, and most alarms are approved reflexively. It is linked to A04 (gate fatigue).
- Status: active.

## D25 — Second A02 measure: proposal acceptance

- Decision: next to D18, measure proposal acceptance: ≥70% of proposed rules accepted without substantial rewrite, each with a source. It is a second measure. It does not replace D18; D18's decision rule is unchanged. Record it in #53 (done as a comment on #53, 2026-12-09).
- Owner's answer, 2026-12-09 (brief Q11): D18 decides. On its first use D25 is informative: below 70% triggers a review of the rejected proposals, not a stop. If D25 passes and D18 fails, D18 decides.
- Status: active.

## D26 — Adoption criteria are a post-R1 goal

- Decision: 5–10 repositories, with ≥6 of 10 teams still using the tool after 8 weeks, is a goal for after release gate R1. It is not a current criterion. The business goal stays open-source adoption, with no revenue goal, pricing or hosted tiers (N01 unchanged).
- Status: active.

## A03 — Platform risk (assumption, not a decision)

- Added risk: agent and code-host vendors (GitHub, Anthropic, Cursor) may build a similar rule-and-gate feature into their products. Evidence: none yet. Smallest test: check their public roadmaps and changelogs at each brief refresh.

## Collection plan — seeded-violation experiment

- Add a seeded-violation experiment on a copy of Pilot A. Part of the violations come from a different model than the one that wrote the tests, and all of them stay hidden until scoring.
- Scoring (owner's answer to Q13): the ≥70% target counts only the violations produced by the other model; owner-made violations are reported separately as supporting data.
