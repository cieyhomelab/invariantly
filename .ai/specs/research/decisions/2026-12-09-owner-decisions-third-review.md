# Owner decisions from a third external review — 2026-12-09

- Date, owner: 2026-12-09, project owner (cieyhomelab maintainer), written instruction to the `om-discover --refresh` session of 2026-12-09.
- Origin: a third review of the product, written by another AI model on 2026-12-09. It read the code at commit e34fb49. The review itself is not stored in this repository. The owner accepted only the points below; nothing else in the review enters the brief. The points began as the reviewer's suggestions. The owner's acceptance makes them decisions, a rule or a recorded risk. It does not make them evidence.

## D27 — "Linked" and "verified" are different states of a rule

- Decision: a rule is *linked* when it has an active marked test, and *verified* only when that test has been shown to fail when the promise breaks. `check` proves only that a rule is linked.
- Example of the gap, given by the owner: a test marked `[INV-01]` whose body is `expect(true).toBe(true)` passes `check` today. The session reproduced this with the CLI built from this commit (`@invariantly/cli` 0.0.3): a registry with one rule and that one test gave exit `0` and "each with an active test".
- Status: active.

## R09 — A linked test counts as verified only after it fails on a planted violation (planned)

- Rule: every test linked to a rule, hand-written or generated, counts as verified only after it fails on a planted violation.
- Applies to: a future verify step. Not built; `check` is unchanged.
- R06 is unchanged and remains the generate-side case of this rule.
- Not decided: how the registry records linked versus verified (the field) and the name of the command. Recorded as an open question; it does not block the check-only pilot.
- Status: planned.

## Riskiest assumption — false sense of safety

- Risk: users read a green `check` as "promises are protected", while it only shows that every rule is linked.
- Evidence: none.
- Smallest test: in the pilot, count the linked tests that fail to catch a planted violation.

## D23 and the seeded-violation collection plan entry — preferred held-out set

- The preferred held-out set is real historical bugs taken from git history (the commit before the fix), from Pilot A plus 2–3 public repositories. They are independent of any model by construction.
- Violations written by another model become a supplement.
- The Q13 scoring answer stays: the ≥70% target is scored only on violations not written by the owner or by the model that wrote the tests.
- Owner's answer to Q15, 2026-12-09: a historical bug counts toward the ≥70% score whoever introduced it. The Q13 exclusion covers only violations written on purpose by the owner or by the model that wrote the tests. Two conditions: the bug predates the test linked to the rule it breaks, and the model writing the tests is not shown the fixing commit.
- Not adopted: the reviewer's suggestion of 20 open-source projects. It is out of budget (D17: 1–2 days a week).

## README

- The owner asked that the README state what a passing `check` means and does not mean, that verification against planted violations is planned, and that during the pilot a contract change is reported without stopping the check (D19–D20) while a missing test stops it, with blocking reviewed after the pilot month.

## Open after the independent review of this refresh (not owner decisions)

- Q14 (extended): whether a rule is verified when one of its linked tests fails or only when all do, and where the verify step sits in Scope.
- Q15 (answered 2026-12-09, see above): whether a historical bug counts toward the ≥70% score when it was introduced by the owner or by the model that writes the tests. Pilot A is the owner's project; if its historical bugs were introduced by the owner or by an agent, the restated Q13 rule may exclude them. How Pilot A's code was written is not recorded in this repository.
