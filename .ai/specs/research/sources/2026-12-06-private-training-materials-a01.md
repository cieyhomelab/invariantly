# Non-public training materials on AI-assisted SDLC: findings for A01

- Date reviewed: 2026-12-06
- Related: issue #8, assumptions A01 (core pain), A02 (agent-proposed tests), A03 (alternatives)
- Evidence type: secondary. Paid training materials on agentic software delivery (lessons, recordings, Q&A). The materials are not public, so this note keeps only conclusions and references to public facts. The full private review is kept outside this repository.
- Method: semantic search across ~25 lessons plus two lessons read in full. Some recordings and attachments were missing.

## Bottom line

No strong A01 case: no first-hand report of an agent silently breaking an intended rule in production while CI stayed green and review approved it. Eleven partial cases, all weak: staged demos, or violations that review, a bot or an integration test caught.

## What supports A01 (mechanism, not incidence)

1. **Same author for rule and test.** In a demo, three bugs passed green CI, including a broken booking rule (time-zone handling). The unit tests checked what the agent itself had assumed. The bugs were planted on purpose for the lesson.
2. **Agent rewrites the test together with the rule.** Asked to relax a validation, an agent changed the rule, edited the unit test and dropped a required field so existing tests passed. Only a human-written integration test caught it.
3. **Agent-written tests miss harder business rules.** The instructor had to add a test for a business rule the generated tests did not cover.
4. **Instructions silently not loaded.** A large AGENTS.md exceeded a coding agent's default instruction size limit and the rest was dropped without warning. *(Public fact about the tool's default; verify the current limit before citing.)*
5. **Research cited in the materials** (verify primary sources before using publicly):
   - a study of agent fixes that passed benchmark tests found some broke other project tests and a larger share behaved differently from the reference fix;
   - a study on underspecified tasks found agents usually guess instead of asking.

## Strong support for the review-capacity problem (B)

- A study cited in the materials (one company, ~800 developers) reports PR volume growing much faster than reviewer count, and the share of PRs seen by at least one human dropping noticeably with no explicit decision to allow it. *(Verify primary source.)*
- A public open-source project handling a few hundred PRs per week routes human attention with risk labels. Permissions, data isolation, money, migrations and shared contracts are "high risk" and need evidence plus a second human reviewer. Everything else goes to automation first.
- Recurring advice: keep both ends of the process (requirements and the merge decision) with a human.

## What argues against A01 as a *silent* problem

- Real violations shown from a public open-source PR queue (hard-coded demo credentials, a module reading another module's table directly, a retry that refunded twice) were all **caught** by a bot or human review.
- An audit of a course repository found that code followed recorded decisions better than the documents did. Agent-instruction rules matched the code best of all categories. The dominant problem was **documentation drift**, not agents breaking rules.
- Instructors consider an occasional production bug acceptable in typical business apps. Full control is framed as necessary only in safety-critical domains.

## Reframing suggested by the evidence

The most concrete pain is **a rule that nobody deterministically enforces, or that silently stopped being enforced**:

- a coverage rule in agent instructions while the test config excluded several files (a broken path pattern, a missing entry);
- instructions silently truncated;
- a decision superseded in code but never formally replaced in the docs.

This points to the value of **registry + bound test + proof that the gate actually runs**, more than to blocking rule changes alone.

## Implications for invariantly

| Finding | Already covered | Gap / follow-up |
|---|---|---|
| Agent edits test and rule together | `check` contract-change: registry change, contract path, `marker-removed`, `skip-added` | Consider a reason for "marker test body changed in the same PR as a contract path" (advisory only) |
| Rule declared but not enforced | Coverage failure for approved rule with no marker; pytest static marker spec honours `testpaths`, `python_files`, `norecursedirs`, `-m`, skips | Check that marker tests are inside the runner's collected set for vitest too (include/exclude globs), and warn when they are not |
| Gate silently broken | Self-test with a planted violation (methodology) | Make the self-test a documented `check` option or CI recipe early, not later |
| Same author for rule and test | Agents only propose; human approves registry | A02 rubric: reject tautological tests and tests that mirror the implementation; prefer tests written from the rule statement |
| Doc drift dominates | Registry status `to-confirm`, generated INVARIANTS.md | Consider `supersedes` field per rule (later; not 0.1) |

## Alternatives seen (A03)

- Backward-compatibility / contract documents enforced by **LLM review** (closest to invariantly, but not deterministic).
- CODEOWNERS + branch rulesets (human approval by path, not by rule).
- Agent tool hooks (block tools, not intent).
- Spec versioning with delta sections (no gate).
- Deterministic gates: SAST/DAST/SCA, mutation testing, fuzzing, size limits.
- AI review tools (independent measurements cited at roughly 15–45% detection; verify).

No tool combining approved domain rules + bound tests + deterministic block on rule change without human approval was seen. *(Reviewer's conclusion, not a claim from the materials.)*

## Next steps

- A01 still needs first-hand interviews. Candidates from the materials are tracked privately.
- Verify cited studies against primary sources before using any number publicly.
