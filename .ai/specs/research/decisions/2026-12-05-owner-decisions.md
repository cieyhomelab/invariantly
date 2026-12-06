# D01–D14 — Owner decisions on invariantly's form and 0.1 scope

- Date, owner: 2026-12-05, project owner (cieyhomelab maintainer)
- Origin: the owner's scenario analysis "invariantly — narzędzie open source do testów niezmienników: analiza scenariuszy" (Polish, dated 2026-12-05), supplied as an attachment to the om-discover session of 2026-12-05. The attachment lives outside the repository; this record carries the decisions it states. The owner then asked the session to continue autonomously on assumptions, without further interview answers.
- Status: active (each item below was stated as an owner decision in the source, unless marked otherwise)

## Decisions as stated by the owner

| Id | Decision |
|---|---|
| D01 | invariantly is an open-source product for other people. |
| D02 | It runs locally, the way Cezar or the Claude CLI do. No hosted service. |
| D03 | Implementation language: TypeScript (owner asked for the best extensible option; this was the analyst's recommendation, accepted). |
| D04 | A local web panel is part of version 0.1. |
| D05 | Repository code runs in a container sandbox by default, with a per-repository opt-out ("I trust this repo"). |
| D06 | Further analysis (brief, specification) uses the Open Mercato skills. |
| D07 | Name: invariantly. License: Apache-2.0. |
| D08 | Hypothesis (MPL-2.0) is added to a user's repository only after consent at `init`; the consent is stored in configuration. |
| D09 | Registry format: `invariants.yaml` + JSON Schema + generated `INVARIANTS.md`. |
| D10 | Agents run through the user's installed, unmodified, signed-in coding-agent CLI (`claude` first; later `codex` / `opencode`). invariantly never handles credentials and never uses the subscription session in CI. |
| D11 | No integration with Cezar; invariantly works standalone. Owner's reason: Cezar uses e2e (e2e-inc/e2e, TesterArmy) for testing. |
| D12 | Repository `cieyhomelab/invariantly` (public). |
| D13 | Product form: local CLI + panel on `127.0.0.1`; GitHub Action only as a deterministic checker without AI. Rejected: hosted GitHub App (cost, trust in others' code, maintenance), self-hosted app (entry barrier), Cezar workflow (D11). A skill/plugin for agents is an optional later add-on. |
| D14 | The tool never changes the registry or the contract paths on its own; changes land only on a branch / in a PR approved by a human. |

## Recommendation in the source accepted as the 0.1 combination

The source ends with a "recommended combination for 0.1" and states "no open product decisions at this stage". It is recorded here as the owner's intended direction:

- Test adapters: `pytest` (+ Hypothesis on consent) and `vitest` (+ fast-check).
- AI: `claude` CLI runner on the user's session first; API-key runner second; later Codex / OpenCode and local models.
- Autonomy levels 0–2 (report; PR with registry and checker; PR with new tests, each with a mandatory self-test). Level 3 (PR guard) is a second version; level 4 (auto-repair) deferred / never by default.
- Target: domain logic (states, roles, permissions, history) in Python/TS; brownfield with documentation first, then greenfield with a specification.
- Deferred: auto-repair, more languages, e2e adapter, audit features, skill as a separate product, hosted version.
- Pilot: Pilot A (stage 1) + one greenfield project. Pilot A is a private project; its name and details are kept outside this repository. The source says the invariant-spec guide artefact was written for it. Criterion: does the tool reach on its own a registry close to the 18 agent-proposed rules, to be owner-reviewed, and does it catch a real promise change within a month.

## Beliefs in the source (not decisions, not evidence)

- Main user group: solo developers working with AI agents whose pain is "the agent quietly breaks rules"; also teams with human review, autonomous agent pipelines, open-source maintainers flooded by AI PRs, regulated companies (later). These are the owner's assessments; no accounts from such users are included.
- Differentiator versus agentic property-based-testing tools (Anthropic/MATS agentic PBT, Spec-Driven PBT, Datadog Ephyra, Khwand GitHub App, Code-Augur): a human-readable governance layer (registry with a source per rule, consistency checker, contract paths with `contract-change`, whole-graph and architecture tests). Named without links or check dates.
- Claude Code usage rules were summarised from code.claude.com/docs/en/legal-and-compliance as of 2026-12-05; the owner notes they changed several times in 2026 and must be rechecked before every release.

## Consequences, and what would make us revisit

- Stated in the source: provider rules for Claude Code must be rechecked before every release; if rules or plan limits change, the API-key runner and local models are the prepared alternatives (failure scenarios 9–10).
- Added by the discovery session, not by the owner: D04/D05 may deserve a review if the pilot shows the deterministic checker alone delivers the value while the panel and sandbox delay a first release (see the brief, Q06).

## Note on the source's internal tension

The 0.1 combination lists the API-key runner "second", while failure scenario 12 says "one runner at the start". Whether the API-key runner is in 0.1 is open (brief Q05).

# D15–D18 — Owner answers to the brief's open questions (Q03–Q06)

- Date, owner: 2026-12-05, project owner (cieyhomelab maintainer), given in the om-backlog session after the research backlog (#6–#11) was filed.
- Status: active. The parts of D17 and D18 first stated as proposals were confirmed by the owner later on 2026-12-05 (see below).

| Id | Answers | Decision |
|---|---|---|
| D15 | Q03 | The build order proposed in the brief is confirmed, with one change: step 1 (`check`, pytest/vitest marker collection, the GitHub Action; no AI) starts now, in parallel with step 0 (the manual A02 test), because it is useful whatever A02 shows. Steps 2–4 (the `claude` runner with `analyze`/`propose`; `generate` with self-tests; panel and sandbox) follow in D15 order. |
| D16 | Q05 | Only the `claude` CLI runner is in 0.1. The API-key runner moves to 0.2 (Later). This resolves the tension noted above between the 0.1 combination and failure scenario 12. |
| D17 | Q06 | Time budget: 1–2 days a week. Pilot start: the day step 1 (`check` + the Action) runs in Pilot A's CI. |
| D18 | Q04 | The A02 result is judged by the owner against the owner-reviewed baseline (research task E01-T04), matching rules by meaning, not wording. **Continue:** at least 70% of baseline rules found and at most 30% of proposals are noise. **40–69% found:** one more iteration of the propose prompt, then re-test once. **Below 40% found:** narrow 0.1 to `check` + a manual registry, and drop `analyze`, `propose` and `generate` from 0.1. The "one month" for catching a real promise change counts from the pilot start; no `contract-change` event in that month means "not yet observed", not failure. |

What these do not change: the Problems and Target group in the brief still rest on the owner's belief (A01); the research tasks #7–#11 remain the way to test it.

## Confirmation, 2026-12-05 (later the same day)

The owner confirmed the parts first stated as proposals: the D17 pilot start (the day step 1 runs in Pilot A's CI), the D18 40–69% path (one more propose-prompt iteration and one re-test), and the D18 month rule (counted from the pilot start; no `contract-change` event in that month means "not yet observed", not failure). D17 and D18 are active in full.

For #13 (E02-S01) the owner asked that any `invariants.yaml` change ship as a separate pull request labelled `contract-change`, which the owner reviews.

# 2026-12-06 — A01 after desk research (#8)

- Owner instruction, 2026-12-06: close E01-T02 (#8) as "desk research completed"; do **not** mark A01 as validated.
- A01 status: **unconfirmed (secondary sources only)**. Five secondary sources (owner last-case note, public podcast note, The 5 channel note, Agentic Review note, private training-materials note) gave no strong first-hand case. Strong signal: human review capacity is rationed and teams route attention by risk.
- Proposed **A01′** (status: **to test**): teams have rules they believe are enforced — by CI, tests or review — that are not deterministically enforced, or are silently unenforced.
- Q02 stays open; it needs first-hand interviews, tracked in #32 (E01-T02b). Its closing comment decides: continue / reframe again / narrow 0.1.
- The product brief's Riskiest assumptions table carries both rows.
