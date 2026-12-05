# Pilot A: owner review of the agent-proposed rules (E01-T04, D15 step 0a)

- Date: 2026-12-05
- Tag: `[DOCUMENT]` owner review
- Pilot A is a private project; rule texts, paths and names stay outside this repository.

## Result

- 18 agent-proposed rules reviewed by the owner.
- 11 kept as written.
- 6 reworded: they described the current shape of the code (module names, constants, data formats) and were rewritten as the promise behind it.
- 1 dropped from the registry: an engineering standard (number rounding), kept as an ordinary test, not a product promise.
- 1 rule added by owner decision. It came from an open question in the spec, not from the code, so it is scored separately in E01-T05.

Baseline for E01-T05: 17 reviewed rules, plus 1 owner-added rule scored separately.

## Observations for the product

- 7 of 18 agent-proposed rules (39%) needed an owner decision beyond "keep": 6 described code shape rather than a promise, and 1 was not a product promise at all. This supports R07 (rules from code start as `to-confirm`) and suggests `propose` should ask "what does this protect for the user?" before writing a rule.
- The owner-added rule came from an open question in the spec, not from the code. Some promises exist only as decisions, so `propose` should read decisions and open questions, not only code.
