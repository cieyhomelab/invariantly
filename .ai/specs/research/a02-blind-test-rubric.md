# A02 blind test: scoring rubric (E01-T05, #11)

- Applies to: each model's blind run in E01-T05 (D15 step 0b), scored against the owner-reviewed baseline (`2026-12-05-pilot-a-baseline-summary.md`).
- Thresholds and who judges: D18 (`decisions/2026-12-05-owner-decisions.md`). This rubric does not change them; it lists what counts as a match and what counts as noise.

## Matching a proposed rule to the baseline

- Match by meaning, not wording (D18).
- Score the owner-added baseline rule separately (E01-T04).

## Noise: reject a proposal when

- it describes the current shape of the code (module names, constants, data formats) rather than the promise behind it;
- it is an engineering standard, not a product promise;
- reject tests that mirror the implementation instead of the rule statement; reject tautological tests.

## Sources

- `2026-12-05-pilot-a-baseline-summary.md` — code-shape and non-promise rules seen in the baseline review.
- `sources/2026-12-06-private-training-materials-a01.md` — tautological tests and tests written by the same author as the rule.
