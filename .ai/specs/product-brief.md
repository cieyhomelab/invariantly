# invariantly — product brief

- Date: 2026-12-05 (refreshed 2026-12-05 with the E01 research results; refreshed 2026-12-06: Q02 blocking split by scope)
- Mode: own (the product exists at 0.0.x but has no known users yet); Owner: project owner (cieyhomelab maintainer); Pass: full, first drafted without interview answers on the owner's request to continue on assumptions; refreshed with the owner's written answer to Q01, a benchmark of five tools and the owner's review of the Pilot A rules.
- Evidence basis: three owner sources and one benchmark. (1) The owner's scenario analysis of 2026-12-05, which records decisions and beliefs. (2) The owner's written answer to Q01: no case of an agent breaking or nearly breaking an intended promise. (3) The owner's review of the 18 agent-proposed Pilot A rules, recorded as counts only; Pilot A is a private project and its rule texts stay outside this repository. (4) A check of five comparable tools from public pages on 2026-12-05. Also the repository. There are no interviews with anyone outside the project and no usage data. Observations about other users: none. Most consequential untested belief: developers working with AI agents have promises silently broken often enough to adopt a tool for it (A01); interviews outside the project (#8) are now its main test.
- Coverage: 57 claims — 43 sourced (interview 1, data 0, document 38, product 3, benchmark 1), 0 synthetic, 14 assumed; 2 entries on the collection plan. These are tagged lines, not independent evidence: the one interview is the owner's own answer, the document lines are almost all owner decisions or the owner's review, and the benchmark is one check of five tools.
- Synthetic hypotheses outside Coverage: 0
- Definition of Ready signed by: not yet signed for the whole 0.1. Problems and Target group beyond the owner's own pilot have no user evidence, and the owner's own experience gives none either (A01). Q03–Q06 were answered on 2026-12-05 (D15–D18). Ready for: interviews outside the project (#8), the A02 blind run (#11, unblocked now that the baseline exists), and D15 step 1 (`check`, marker collection, GitHub Action, #12) for the owner's own pilot. Steps 2–4 wait for the A02 result (#11).
- Sources: `.ai/specs/research/decisions/2026-12-05-owner-decisions.md`; `.ai/specs/research/interviews/2026-12-05-owner-last-case.md`; `.ai/specs/research/2026-12-05-pilot-a-baseline-summary.md`; `.ai/specs/research/benchmarks/2026-12-05-comparable-tools.md`; `.ai/specs/research/interviews/interview-guide.md`; `README.md`; `invariants.yaml`; `docs/format.md`; `SECURITY.md`; `packages/cli/package.json`

## Decision summary

The current decision is what goes into 0.1, in what order, and what result would make the owner continue or turn back. The product's form and the 0.1 contents are owner decisions (D01–D14). The owner confirmed the build order on 2026-12-05 (D15), with step 1 starting now in parallel with the A02 test. Only the `claude` runner is in 0.1; the API-key runner moves to 0.2 (D16). The budget is 1–2 days a week (D17), and the A02 result has a decision rule (D18).

Who has the problem is not established. The owner believes solo developers working with AI agents are the main group, because "the agent quietly breaks rules" (A01). Asked for the last real case, the owner reported none. That can mean it is rare, that tests, review and agent instructions already catch it, or that it happened unnoticed because nothing records the promises; the answer cannot tell these apart. Nobody outside the project has been asked yet, so interviews outside the project (#8, guide ready) are now the main evidence for A01, with the pilot month as a second source once `check` runs (D18).

The 0.1 scope is broad: eight commands, two adapters, an agent runner, a local panel, a container sandbox and a GitHub Action (see Scope). The source itself lists "too wide a scope" as a failure scenario, and the time budget is 1–2 days a week (D17). D15 therefore tests A02 by hand before building any AI step. The owner has reviewed the 18 agent-proposed rules: 11 kept, 6 reworded, 1 dropped, and 1 rule added by owner decision. The baseline is 17 reviewed rules, plus the owner-added rule scored separately. Next a fresh agent session proposes rules blind (#11), on a copy of Pilot A with the existing invariant spec removed, and its proposal is compared with that baseline and with a second model's proposal. In parallel, `check` and the Action are built now (D15 step 1), because they need no AI and are useful whatever that test shows. The agent steps, panel and sandbox follow in order, and wait for the A02 result: below 40% of baseline rules found, 0.1 narrows to `check` and a manual registry (D18). The panel stays in 0.1 unless D18 narrows it (D04).

The uncertainty most likely to change the plan is whether anyone besides the owner needs this (A01) and whether agents can propose rules close to the owner-reviewed baseline (A02). A check of five comparable tools found none that describes the governance layer (a registry with sources, contract paths, a human gate); A03 is not contradicted for those five, but tools outside that list have not been checked. The baseline review also suggests that `propose` should state what each rule protects for the user and read decisions and open questions, not only code (see Product).

Next: the owner runs the blind A02 test (#11) and interviews developers outside the project using the guide (#8). Step 1 (#12) is built in parallel.

## Vision

Developers who build with AI coding agents can see and approve every change to the promises their application makes, while agents stay free to change how those promises are kept. This is the owner's intended direction, not a demonstrated benefit. `[DOCUMENT]` README.md; D01

## Target group and stakeholders

- Customer (pays): none. The product is free and open source under Apache-2.0. `[DOCUMENT]` D01, D07
- User (uses): the owner's chosen first group is solo developers working with AI agents. Other candidates are teams with human review, autonomous agent pipelines, open-source maintainers receiving AI PRs, and regulated companies (later). No user from any group has been observed. `[ASSUMPTION]` owner's assessment in the scenario analysis, axis 4; see A01
- Target codebases: domain logic (states, roles, permissions, history) in Python or TypeScript; brownfield with documentation first, then greenfield with a specification. `[DOCUMENT]` owner decisions, 0.1 combination
- Stakeholders: the coding-agent providers whose terms bound how invariantly may run their CLIs. `[DOCUMENT]` D10
- Decider for scope decisions: project owner (cieyhomelab maintainer)

## Problems, with evidence

- No observed problem is recorded. The starting point is an invariant-spec guide for Pilot A with 18 rules. It describes a planned registry (`invariants.md`), a planned `@pytest.mark.invariant` marker, a planned `check_invariants.py` checker and a planned `contract-change` label; none of them is implemented. `[DOCUMENT]` scenario analysis, "starting point", via the decision record
- The 18 rules were proposed by an AI agent on 2026-12-03. The registry spec is a draft and is not implemented; owner decisions T1–T5 on it are pending. It therefore shows the method as designed for one project, not as used. It does not show a problem that occurred, or that others need the tool. `[DOCUMENT]` owner correction, 2026-12-05
- The owner reviewed the 18 rules on 2026-12-05: 11 kept as written, 6 reworded because they described the current shape of the code rather than a promise, 1 dropped as an engineering standard rather than a product promise, and 1 rule added by owner decision from an open question in the spec. `[DOCUMENT]` `.ai/specs/research/2026-12-05-pilot-a-baseline-summary.md`
- Asked for the last real case, in Pilot A or any other project, where an agent broke or nearly broke an intended promise, the owner reported none. `[INTERVIEW]` project owner, written answer, `.ai/specs/research/interviews/2026-12-05-owner-last-case.md`
- The "no case" answer has three readings the note cannot separate: it is rare in the owner's projects; existing tests, review and agent instructions catch it; or it happened unnoticed because nothing records the promises. `[ASSUMPTION]` interpretation in `.ai/specs/research/interviews/2026-12-05-owner-last-case.md`; A01
- Belief: solo developers working with AI agents find that an agent quietly breaks the rules they set. `[ASSUMPTION]` owner's assessment, axis 4; A01, Q01
- Belief: teams with human review spend too much effort reading whole diffs to find promise changes. `[ASSUMPTION]` owner's assessment, axis 4; A01

## Product and how it stands out

- What it is: a local tool that keeps a registry of an application's promises, links each to tests, and gates changes to them through a human. See Scope. `[DOCUMENT]` D13, README.md
- Today it only validates the registry format (`validate`, format v0, exit codes 0/1/2). `[PRODUCT]` README.md, packages/cli/package.json (0.0.1)
- It is published on npm as `@invariantly/cli`, because npm rejected the unscoped name. The command is still `invariantly`. `[PRODUCT]` packages/cli/package.json (`name`, `bin`); commit 3e3aaeb
- Claimed difference: other tools generate tests or assertions, while invariantly adds governance. That means a human-readable registry with a source for every rule, a consistency checker, and contract paths with a `contract-change` gate, plus whole-graph and architecture tests. `[ASSUMPTION]` owner's comparison; checked only against the five tools below; A03
- None of the five checked tools describes a registry with a source per rule, contract paths, or a human gate on changes to promises. The closest is CODE-AUGUR, which keeps security invariants with stable ids in the source and re-checks them in later revisions; no human review or gate is described. Public pages only (Spec-Driven PBT from its abstract, Khwand from its author's dev.to article); repositories were not read and no tool was run. "Not described" means the checked page does not mention it. `[BENCHMARK]` `.ai/specs/research/benchmarks/2026-12-05-comparable-tools.md`, checked 2026-12-05
- Complements UI end-to-end tools (for example e2e-inc/e2e) instead of competing with them. `[DOCUMENT]` scenario analysis; README.md "What invariantly is not"

| reference | what it does well | where it falls short for our users | checked on | link |
|---|---|---|---|---|
| Agentic PBT (Anthropic / MATS) | finds real bugs in Python packages; proposes properties and writes Hypothesis tests | bug hunting one target at a time; no persistent set of promises, no gate | 2026-12-05 | https://www.anthropic.com/research/property-based-testing |
| Spec-Driven PBT | states invariants from the specification first, then tests them | a test-generation method; no registry, ownership or gating described | 2026-12-05 | https://neurips.cc/virtual/2026/171477 |
| Ephyra (Datadog) | agents write and improve generators for engineer-defined properties; multi-language | no record of which promises exist or who may change them | 2026-12-05 | https://www.datadoghq.com/blog/ai/agentic-property-based-testing-with-ephyra |
| Khwand (GitHub App) | per-function intent, adversarial tests and fix PRs on every push | function-level intent from code; hosted; Python-first; no project-level promises or gate | 2026-12-05 | https://dev.to/fahadhafeeezofficial/i-built-a-github-app-that-auto-generates-adversarial-tests-for-ai-written-code-heres-how-it-works-3371 |
| CODE-AUGUR (NUS) | security invariants as in-source assertions with stable ids, falsified by fuzzing and re-checked later | security only; no human review or gate described; no human-readable registry | 2026-12-05 | https://arxiv.org/html/2606.18619 |

Details per tool are in `.ai/specs/research/benchmarks/2026-12-05-comparable-tools.md`. Tools outside these five (for example architecture-rule tools and code-owner or policy tools) have not been checked; see the collection plan.

Lessons from the owner's review of the Pilot A rules (inputs for `propose`; not decisions):

- 7 of the 18 agent-proposed rules (39%) needed an owner decision beyond "keep": 6 described code shape rather than a promise, and 1 was not a product promise at all. `[DOCUMENT]` `.ai/specs/research/2026-12-05-pilot-a-baseline-summary.md`
- This supports R07 (rules from code start as `to-confirm`) and suggests `propose` should ask "what does this protect for the user?" before writing a rule. `[ASSUMPTION]` observation in the baseline summary, `.ai/specs/research/2026-12-05-pilot-a-baseline-summary.md`
- The owner-added rule came from an open question in the spec, not from the code. `[DOCUMENT]` `.ai/specs/research/2026-12-05-pilot-a-baseline-summary.md`
- Some promises exist only as decisions, so `propose` should read decisions and open questions, not only code. `[ASSUMPTION]` observation in the baseline summary, `.ai/specs/research/2026-12-05-pilot-a-baseline-summary.md`

## Goals and success criteria

- Business goal: open-source adoption; no target set. `[DOCUMENT]` D01
- User outcome: a change to a promise in a pull request always reaches a human, and every rule has a test that fails when the promise breaks. `[DOCUMENT]` README.md; owner's failure scenarios 3–4
- Primary metric, baseline today, threshold, date: there is no adoption metric. The pilot criterion is under Kill criteria. No baseline exists.
- What must not get worse: provider terms compliance (R02) and the safety of running untrusted repository code (R04). `[DOCUMENT]` D05, D10

## Scope

- **Now (0.1, owner decision):**
  - a TypeScript CLI (npm package `@invariantly/cli`, command `invariantly`) with `init`, `validate`, `analyze`, `propose`, `generate`, `check`, `serve` and `doctor`;
  - the registry per D09;
  - pytest and vitest adapters (R08);
  - the `claude` CLI runner (D10);
  - a local panel (D04);
  - a container sandbox (D05);
  - a GitHub Action that runs `check` without AI (D13);
  - autonomy levels 0–2 under R01.

  Only the `claude` runner is in 0.1 (D16). Build order: D15 — step 1 (`check`, marker collection, the Action) starts now, in parallel with the A02 test; steps 2–4 wait for the A02 result and may be dropped from 0.1 under D18.
- **Later:** the API-key runner (0.2, D16); the `review <PR>` guard (level 3); Codex/OpenCode and local-model runners; an e2e adapter; more languages; audit features; a skill or plugin.
- **Not doing:** see Non-goals.

## Domain glossary

| Term | Meaning | Owned by | Visible to |
|---|---|---|---|
| Rule (invariant) | A one-sentence promise the application keeps, with id `INV-NN`, source and rationale | repository owner | everyone reading `invariants.yaml` / `INVARIANTS.md` |
| Registry | `invariants.yaml`, the source of truth for the rules | repository owner | repository |
| Contract path | A file or glob whose change counts as a change of promise | repository owner | repository, CI |
| `contract-change` | Label or status for a change that touches the registry, contract paths, test markers or test skips; it needs a human | CI checker | PR reviewers |
| Self-test | A run of a generated test against a planted violation, to show the test can fail | invariantly | user |
| Adapter | Per-ecosystem plug-in: `detect`, `collect`, `run`, templates | invariantly | contributors |
| Runner | The way agents are executed (user's CLI, API key, local model) | invariantly | user |

## Key flows

- Current state: a user writes `invariants.yaml` by hand and runs `invariantly validate`; nothing links rules to tests yet. `[PRODUCT]` README.md
- Current state (pilot): Pilot A has a draft spec with 18 agent-proposed rules, a planned marker and a planned checker script. None of the registry is implemented, and owner decisions T1–T5 are pending. `[DOCUMENT]` owner correction, 2026-12-05
- Current state (pilot baseline): the owner has reviewed those rules; the A02 baseline is 17 reviewed rules plus 1 owner-added rule scored separately. `[DOCUMENT]` `.ai/specs/research/2026-12-05-pilot-a-baseline-summary.md`
- Current state (pilot app): Pilot A's promises already exist in its README and decision records, with no registry guarding them. `[DOCUMENT]` owner correction, 2026-12-05
- Future state, decided: invariantly reads the repository and proposes rules. A human approves them in the panel or in the files, and changes land only as a branch or PR (R01). `[DOCUMENT]` D13, D14
- Future state, decided: in every PR, CI runs `check` without AI and marks contract changes. `[DOCUMENT]` D13
- Future state, decided: a generated test is kept only after its self-test fails on a planted violation (R06). `[DOCUMENT]` 0.1 combination, autonomy level 2

## Business rules

| Id | Rule | Applies to | Source | Status | Review by | Required path to change | Owner | Supersedes |
|---|---|---|---|---|---|---|---|---|
| R01 | The tool never changes the registry or contract paths on its own; changes land only on a branch / PR approved by a human. | agents, panel, CLI | `[DOCUMENT]` D14 | active | unknown | owner approves a superseding row | project owner | none |
| R02 | invariantly runs the user's installed, unmodified agent CLI as a subprocess. It never reads, copies or forwards credentials, has no login of its own, and never uses a subscription session in CI. It never bundles or installs the agent CLI. Default parallelism is 1–2 agents. | runners, CI | `[DOCUMENT]` D10; SECURITY.md | active | before every release (provider terms) | owner approves a superseding row | project owner | none |
| R03 | CI checks run without any AI call. | `check`, GitHub Action | `[DOCUMENT]` D13; AGENTS.md | active | unknown | owner approves a superseding row | project owner | none |
| R04 | Repository code runs in a container by default, with only the worktree mounted, no access to agent credentials, and no network inside the container except during dependency installation. The user can opt out per repository after an explicit confirmation. | sandbox | `[DOCUMENT]` D05 | active | unknown | owner approves a superseding row | project owner | none |
| R05 | The panel binds only to `127.0.0.1` and requires a one-time token. | panel | `[DOCUMENT]` scenario analysis, "architecture after decisions", panel | active | unknown | owner approves a superseding row | project owner | none |
| R06 | A generated test is kept only if its self-test catches a planted violation. | `generate` | `[DOCUMENT]` 0.1 combination, autonomy level 2 | active | unknown | owner approves a superseding row | project owner | none |
| R07 | Rules derived from code get status `to-confirm` until a human approves them. | `propose` | `[DOCUMENT]` scenario analysis, registry format; schema v0 | active | unknown | owner approves a superseding row | project owner | none |
| R08 | Hypothesis (MPL-2.0) is added to a user repository only after consent at `init`. | pytest adapter | `[DOCUMENT]` D08 | active | unknown | owner approves a superseding row | project owner | none |

## Non-goals

| Id | We are not building | Why | Owner | Status | Review by | Required path to change | Source | Supersedes |
|---|---|---|---|---|---|---|---|---|
| N01 | A hosted service or GitHub App | cost, trust in other people's code, maintenance | project owner | active | unknown | owner approves a superseding row | `[DOCUMENT]` D02, D13 | none |
| N02 | UI end-to-end testing | e2e tools cover it; invariantly guards domain and code promises | project owner | active | unknown | owner approves a superseding row | `[DOCUMENT]` README.md; scenario analysis | none |
| N03 | Automatic repair of code when a rule fails (by default) | high risk | project owner | active | unknown | owner approves a superseding row | `[DOCUMENT]` scenario analysis, autonomy level 4 | none |
| N04 | Integration with Cezar | Cezar uses e2e; invariantly works standalone | project owner | active | unknown | owner approves a superseding row | `[DOCUMENT]` D11 | none |

## Decisions

| Id | Date | Decision | Why | Owner | Status | Review by | Required path to change | Source | Supersedes |
|---|---|---|---|---|---|---|---|---|---|
| D01–D14 | 2026-12-05 | Product form, language, license, registry format, runner, sandbox, panel in 0.1, no Cezar integration; see the record | see the record (D03 was an accepted analyst recommendation) | project owner | active | D10: before every release; others unknown | owner approves a superseding row | `[DOCUMENT]` `.ai/specs/research/decisions/2026-12-05-owner-decisions.md` | none |
| D15 | 2026-12-05 | Build order for 0.1: (0) test A02 by hand, without new code: (0a) owner review of the 18 agent-proposed rules as the baseline, (0b) a blind run in a fresh session on a copy without the existing invariant spec, repeated with a second model; (1) `check`, pytest/vitest marker collection and the GitHub Action, used on the pilot — **started now, in parallel with step 0**; (2) the `claude` runner with `analyze`/`propose`; (3) `generate` with self-tests; (4) panel and sandbox. Steps 2–4 follow in this order. Release 0.1 only when all are done (D04 unchanged), unless D18 narrows 0.1. | Step 0 answers the riskiest product question at almost no cost. Step 1 needs no AI and is useful whatever A02 shows, so the owner starts it at once. | project owner | active | when the A02 result (#11) is in | owner approves a superseding row | `[DOCUMENT]` owner answer to Q03, 2026-12-05, in the decision record | the 2026-12-05 agent proposal of D15 |
| D16 | 2026-12-05 | Only the `claude` CLI runner is in 0.1; the API-key runner moves to 0.2. | One runner at the start (failure scenario 12); resolves Q05. | project owner | active | before every release (with R02) | owner approves a superseding row | `[DOCUMENT]` owner answer to Q05, 2026-12-05 | none |
| D17 | 2026-12-05 | Time budget 1–2 days a week. Pilot start: the day step 1 runs in Pilot A's CI (confirmed 2026-12-05). | Resolves Q06. | project owner | active | when step 1 is done | owner approves a superseding row | `[DOCUMENT]` owner answer to Q06, 2026-12-05 | none |
| D18 | 2026-12-05 | The A02 result is judged by the owner against the owner-reviewed baseline (E01-T04, #10), matching rules by meaning. Continue: ≥70% of baseline rules found and ≤30% of proposals noise. 40–69%: one more propose-prompt iteration, then one re-test. <40%: narrow 0.1 to `check` + manual registry; drop `analyze`/`propose`/`generate` from 0.1. The month for catching a real promise change counts from the pilot start; no `contract-change` event in it means "not yet observed", not failure. | Resolves Q04; confirmed in full 2026-12-05. | project owner | active | when #11 is closed | owner approves a superseding row | `[DOCUMENT]` owner answer to Q04, 2026-12-05 | none |

## Riskiest assumptions

| Id | Assumption | Importance | Evidence today | If false | Smallest test | Owner | By when | Result |
|---|---|---|---|---|---|---|---|---|
| A01 | Developers working with AI agents have domain promises silently broken often enough, and at enough cost, to adopt a registry + gate. `[ASSUMPTION]` owner's assessment | high | the owner's own answer (2026-12-05): no case reported; three readings, none ruled out (`.ai/specs/research/interviews/2026-12-05-owner-last-case.md`). No account from anyone outside the project yet | the product has no audience beyond its author; scope should shrink | interviews with developers outside the project about their last case, using `.ai/specs/research/interviews/interview-guide.md` (#8); during the pilot month, count `contract-change` events and caught violations (D18) | project owner | unknown | unconfirmed (secondary sources only). Desk research for #8 closed 2026-12-06: five secondary sources (owner last-case note; `.ai/specs/research/sources/2026-12-06-public-source-ai-coding-podcast.md`, `…-public-sources-the5-channel.md`, `…-public-sources-agentic-review.md`, `…-private-training-materials-a01.md`) give no strong first-hand case; strong signal that human review capacity is rationed and teams route attention by risk; evidence points to reframing as A01′. Not validated |
| A01′ | Teams have rules they believe are enforced (by CI, tests or review) that are not deterministically enforced, or are silently unenforced, and this matters enough to adopt a registry + gate. `[ASSUMPTION]` proposed reframing of A01 from desk research, 2026-12-06 | high | secondary sources only (see A01); no first-hand account | the gate has no felt need; scope should shrink further | interview 3–5 developers outside the project with the A01′ questions in `.ai/specs/research/interviews/interview-guide.md` (#32); decision: continue / reframe again / narrow 0.1 | project owner | unknown | to test |
| A02 | Agents can derive, from a documented repo, a registry close to an owner-reviewed one. `[ASSUMPTION]` owner's pilot hypothesis | high | baseline ready: 17 owner-reviewed rules plus 1 owner-added rule scored separately (`.ai/specs/research/2026-12-05-pilot-a-baseline-summary.md`). No blind run yet | the analyze/propose half of the product does not deliver; `check` + a manual registry remain | D15 step 0b (#11): in a fresh session, on a copy of Pilot A with the existing invariant spec removed (also from the copy's git history, so the model cannot read it), the installed `claude` proposes rules blind. Compare them with the baseline by meaning: which it found, which it missed, which extra ones are worth keeping; score the owner-added rule separately. The 18 rules came from an agent too, so a model of the same family may agree with them for that reason alone. Repeat with a second model. Judged under D18. Reject tautological tests (test asserts what the code does, not the rule) (added 2026-12-06, `.ai/specs/research/sources/2026-12-06-public-sources-agentic-review.md`) | project owner | unknown | untested |
| A03 | Existing tools do not already provide the governance layer. `[ASSUMPTION]` owner's comparison; five named tools checked | medium | none of the five checked tools describes a registry with sources, contract paths or a human gate; public pages only, Spec-Driven PBT from its abstract (`.ai/specs/research/benchmarks/2026-12-05-comparable-tools.md`) | the claimed difference disappears; consider contributing or integrating instead | wider search beyond the five tools, for example architecture-rule tools and code-owner or policy tools (collection plan) | project owner | unknown | not contradicted for the five checked tools; wider search open |
| A04 | Users will accept the `contract-change` gate without fatigue. `[ASSUMPTION]` owner's failure scenario 5 | medium | none | gate gets disabled; narrow the default contract paths | count gate stops and overrides during the pilot month | project owner | unknown | untested |
| A05 | Running the user's signed-in `claude` CLI as a subprocess stays within provider terms and plan limits. `[ASSUMPTION]` owner's reading of code.claude.com legal-and-compliance on 2026-12-05 | high | owner summary only; billing rules for the SDK and `claude -p` on plans changed several times in 2026 (support article 15036540, per the owner) | runner 1 must be dropped for API-key or local models | re-read provider terms and billing rules before every release (R02) | project owner | before every release | untested |
| A06 | Target users have Docker, OrbStack or Podman available. `[ASSUMPTION]` | low | none | the sandbox default blocks first use; the no-sandbox path matters more | record `doctor` results during the pilot | project owner | unknown | untested |
| A07 | Rules proposed from existing code will not lock bugs in as promises once they carry `to-confirm` (R07) and a source. `[ASSUMPTION]` owner's failure scenario 2 | medium | none | registries encode defects; trust in proposals drops | in the D15 step 0 comparison, note any proposed rule that describes a known defect | project owner | unknown | untested |

## Kill criteria

The owner's pilot criterion, set on Pilot A (stage 1) plus one greenfield project, has two parts. Does the tool reach on its own a registry close to the owner-reviewed baseline (17 reviewed rules, plus 1 owner-added rule scored separately; D15 step 0a)? Does it catch a real promise change within a month? `[DOCUMENT]` owner decisions, 0.1 combination

The owner set the decision rule on 2026-12-05 (D18): the owner judges against the owner-reviewed baseline, matching by meaning. At least 70% of baseline rules found with at most 30% noise means continue; 40–69% means one more prompt iteration and one re-test; below 40% means 0.1 narrows to `check` and a manual registry. The month counts from the pilot start (D17); a month without a `contract-change` event is "not yet observed", not failure.

No criterion exists for adoption by others.

## Hypotheses to test

None. No synthetic walkthrough was run.

## Open questions

| Id | Question | Blocking | Who can answer | Status |
|---|---|---|---|---|
| Q01 | What was the last real case, in Pilot A or any other project, where an agent broke or nearly broke an intended promise, even without a registry? How was it found and what did it cost? | yes: Problems has no observed basis | project owner | answered 2026-12-05: no case reported (`.ai/specs/research/interviews/2026-12-05-owner-last-case.md`); #7 closed |
| Q02 | Has anyone outside the project described this problem from their own work? | no | project owner, then developers outside the project | open; evidence: first-hand interviews with developers outside the project, tracked in #32 (A01′) |
| Q03 | Does the owner accept the build order in D15? | yes: ordering of 0.1 work | project owner | answered 2026-12-05: D15 confirmed with step 1 in parallel |
| Q04 | For the pilot: what counts as "close" to the owner-reviewed baseline (D15 step 0a), and who judges it? From what date is the month counted? Which result means continue, narrow to `check`, or stop? | no for D15 steps 0–1; yes for judging the pilot | project owner | answered 2026-12-05: D18 |
| Q05 | Is the API-key runner part of 0.1? The 0.1 combination lists it "second", while failure scenario 12 says "one runner at the start". Recommended (agent proposal): only the `claude` runner in 0.1, the API-key runner in 0.2. The owner has to confirm. | yes: runner scope of 0.1 | project owner | answered 2026-12-05: D16, `claude` only in 0.1 |
| Q06 | How much time can go into 0.1, and by when should the pilot start? | yes: whether the full 0.1 scope (D04, D05) fits before the pilot | project owner | answered 2026-12-05: D17, 1–2 days a week; pilot starts when step 1 runs in Pilot A's CI |

## Definition of Ready addendum (own)

Problems and Target group have no user evidence. Every claim about users is the owner's belief (A01), and the owner's own answer to Q01 reports no case. A02 now has a baseline and A03 is not contradicted for five checked tools; neither of these is evidence of the problem. D01–D14 and R01–R08 are owner decisions from the source document, and that acceptance does not test the beliefs behind them. On 2026-12-05 the owner answered Q03–Q06 (D15–D18). The brief is ready for research (#8) and for the blind A02 run (#11, D15 step 0b). It is also ready for D15 step 1 — `check`, pytest/vitest marker collection and the GitHub Action — scoped to the owner as the pilot user on Pilot A and on this repository: its need rests on documents (Pilot A's promises exist in its README and decision records with no registry guarding them; this repository's own `[INV-NN]` tests), its decisions D09, D13, D14 and R03 are active, and it needs no AI. That scope does not establish demand from anyone else (A01). Steps 2–4 are not ready: they wait for the A02 result (#11) under D18.

Release gate R1 — before agent-driven features of 0.1 or any public announcement: #32 (A01′ interviews) done and Q02 answered via `om-discover --refresh`. Reason: D15 starts step 1 (`check`, marker collection, GitHub Action) now because it needs no AI and is useful whatever the evidence shows; D17 starts the pilot when step 1 runs in Pilot A's CI. Neither needs Q02; work beyond the pilot does.

## Collection plan

### Do developers outside the project experience agents silently breaking intended rules, and what do they do about it today?

- What decision or work needs it: Target group and A01; implementation readiness beyond the pilot (Q02)
- Who can answer it: developers who build applications with AI coding agents, in the owner's first group or other candidate groups
- How: interviews asking for their last case and present workaround, following `.ai/specs/research/interviews/interview-guide.md`; no sample size set
- Owner and by when: project owner; unknown
- Template: `.ai/specs/research/templates/interview-note.md`

### Which tools beyond the five checked ones already provide a registry, contract paths or a human gate on promise changes?

- What decision or work needs it: the claimed difference (A03); the five named tools were checked on 2026-12-05 and none describes the governance layer
- Who can answer it: project owner or a contributor, from public pages and repositories
- How: a wider search, for example architecture-rule tools and code-owner or policy tools; one benchmark check per tool found
- Owner and by when: project owner; unknown
- Template: `.ai/specs/research/templates/benchmark-check.md`
