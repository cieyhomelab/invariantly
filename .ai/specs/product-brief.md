# invariantly — product brief

- Date: 2026-12-05
- Mode: own (the product exists at 0.0.1 but has no known users yet); Owner: project owner (cieyhomelab maintainer); Pass: full, but drafted without interview answers. The owner asked the session to continue autonomously on assumptions.
- Evidence basis: one source document, the owner's scenario analysis of 2026-12-05, which records the owner's decisions and beliefs. Also the repository at 0.0.1. There are no interviews, usage data or checked benchmarks. Observations about users: none. The 18 rules for Pilot A, the planned pilot, were proposed by an AI agent on 2026-12-03 and are to be reviewed by the owner. Pilot A is a private project; its name and details are kept outside this repository. The registry spec is a draft and is not implemented yet, and owner decisions T1–T5 on it are pending. Its promises already exist in its README and decision records. No incident is recorded. Most consequential untested belief: developers working with AI agents have promises silently broken often enough to adopt a tool for it (A01).
- Coverage: 45 claims — 33 sourced (interview 0, data 0, document 30, product 3, benchmark 0), 0 synthetic, 12 assumed; 3 entries on the collection plan. These are tagged lines: almost every sourced line cites the same owner document, which records decisions, not user evidence.
- Synthetic hypotheses outside Coverage: 0
- Definition of Ready signed by: not yet signed for the whole 0.1. Problems and Target group beyond the owner's own pilot have no user evidence (A01). Q03–Q06 were answered by the owner on 2026-12-05 (D15–D18). Ready for: research (#6–#11), the manual A02 test, and D15 step 1 (`check`, marker collection, GitHub Action) for the owner's own pilot. Steps 2–4 wait for the A02 result (#11).
- Sources: `.ai/specs/research/decisions/2026-12-05-owner-decisions.md`; `README.md`; `invariants.yaml`; `docs/format.md`; `SECURITY.md`; `packages/cli/package.json`

## Decision summary

The current decision is what goes into 0.1, in what order, and what result would make the owner continue or turn back. The product's form and the 0.1 contents are owner decisions (D01–D14). The owner confirmed the build order on 2026-12-05 (D15), with step 1 starting now in parallel with the A02 test. Only the `claude` runner is in 0.1; the API-key runner moves to 0.2 (D16). The budget is 1–2 days a week (D17), and the A02 result has a decision rule (D18).

Who has the problem is not established. The owner believes solo developers working with AI agents are the main group, because "the agent quietly breaks rules" (A01). The only grounding is a draft spec for Pilot A with 18 rules, agent-proposed and still to be reviewed by the owner. The registry is not implemented. No incident, cost or frequency is recorded, and nobody outside the project has been asked (Q01, Q02).

The 0.1 scope is broad: eight commands, two adapters, an agent runner, a local panel, a container sandbox and a GitHub Action (see Scope). The source itself lists "too wide a scope" as a failure scenario, and the time budget is 1–2 days a week (D17). D15 therefore tests A02 by hand before building any AI step. First the owner reviews the 18 agent-proposed rules (keep, edit or drop) to set a baseline. Then a fresh agent session proposes rules blind, on a copy of Pilot A with the existing invariant spec removed, and its proposal is compared with that baseline and with a second model's proposal. In parallel, `check` and the Action are built now (D15 step 1), because they need no AI and are useful whatever that test shows. The agent steps, panel and sandbox follow in order, and wait for the A02 result: below 40% of baseline rules found, 0.1 narrows to `check` and a manual registry (D18). The panel stays in 0.1 unless D18 narrows it (D04).

The uncertainty most likely to change the plan is whether anyone besides the owner needs this (A01), whether agents can propose rules close to the owner-reviewed baseline (A02), and whether other tools already cover the governance layer (A03).

Next: the owner writes down the last real case, in Pilot A or any other project, where an agent broke or nearly broke an intended promise, even without a registry (Q01), runs the manual A02 test (D15 steps 0a–0b), and speaks with developers outside the project (collection plan); research tasks #6–#11. Step 1 is built in parallel.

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
- The 18 rules were proposed by an AI agent on 2026-12-03 and are still to be reviewed by the owner. The registry spec is a draft and is not implemented; owner decisions T1–T5 on it are pending. It therefore shows the method as designed for one project, not as used. It does not show a problem that occurred, or that others need the tool. `[DOCUMENT]` owner correction, 2026-12-05
- Belief: solo developers working with AI agents find that an agent quietly breaks the rules they set. `[ASSUMPTION]` owner's assessment, axis 4; A01, Q01
- Belief: teams with human review spend too much effort reading whole diffs to find promise changes. `[ASSUMPTION]` owner's assessment, axis 4; A01

## Product and how it stands out

- What it is: a local tool that keeps a registry of an application's promises, links each to tests, and gates changes to them through a human. See Scope. `[DOCUMENT]` D13, README.md
- Today it only validates the registry format (`validate`, format v0, exit codes 0/1/2). `[PRODUCT]` README.md, packages/cli/package.json (0.0.1)
- It is published on npm as `@invariantly/cli`, because npm rejected the unscoped name. The command is still `invariantly`. `[PRODUCT]` packages/cli/package.json (`name`, `bin`); commit 3e3aaeb
- Claimed difference: other tools generate tests or assertions, while invariantly adds governance. That means a human-readable registry with a source for every rule, a consistency checker, and contract paths with a `contract-change` gate, plus whole-graph and architecture tests. `[ASSUMPTION]` owner's comparison, competitors not checked; A03
- Complements UI end-to-end tools (for example e2e-inc/e2e) instead of competing with them. `[DOCUMENT]` scenario analysis; README.md "What invariantly is not"

| reference | what it does well | where it falls short for our users | checked on | link |
|---|---|---|---|---|

Deferred: the owner named Anthropic/MATS agentic PBT, Spec-Driven PBT, Datadog Ephyra, Khwand GitHub App and Code-Augur links in the collection plan; not yet checked. See the collection plan.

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
| D17 | 2026-12-05 | Time budget 1–2 days a week. Pilot start: the day step 1 runs in Pilot A's CI *(proposed; the owner may set a date)*. | Resolves Q06. | project owner | active (pilot start: proposal) | when step 1 is done | owner approves a superseding row | `[DOCUMENT]` owner answer to Q06, 2026-12-05 | none |
| D18 | 2026-12-05 | The A02 result is judged by the owner against the owner-reviewed baseline (E01-T04, #10), matching rules by meaning. Continue: ≥70% of baseline rules found and ≤30% of proposals noise. 40–69%: one more propose-prompt iteration, then one re-test *(proposed)*. <40%: narrow 0.1 to `check` + manual registry; drop `analyze`/`propose`/`generate` from 0.1. The month for catching a real promise change counts from the pilot start; no `contract-change` event in it means "not yet observed", not failure *(proposed)*. | Resolves Q04. | project owner | active (marked parts: proposal) | when #11 is closed | owner approves a superseding row | `[DOCUMENT]` owner answer to Q04, 2026-12-05 | none |

## Riskiest assumptions

| Id | Assumption | Importance | Evidence today | If false | Smallest test | Owner | By when | Result |
|---|---|---|---|---|---|---|---|---|
| A01 | Developers working with AI agents have domain promises silently broken often enough, and at enough cost, to adopt a registry + gate. `[ASSUMPTION]` owner's assessment | high | none recorded; the registry method exists only as a draft spec for one project, not yet implemented | the product has no audience beyond its author; scope should shrink | write down the last real case, in Pilot A or any other project, where an agent broke or nearly broke an intended promise, even without a registry (Q01), then ask developers outside the project to describe their last case of an agent breaking an intended rule (collection plan) | project owner | unknown | untested |
| A02 | Agents can derive, from a documented repo, a registry close to an owner-reviewed one. `[ASSUMPTION]` owner's pilot hypothesis | high | none. The 18 existing rules are agent-proposed and not yet owner-reviewed, so they are not yet a baseline. | the analyze/propose half of the product does not deliver; `check` + a manual registry remain | D15 step 0. (0a) The owner reviews the 18 agent-proposed rules and marks each keep, edit or drop; the result is the baseline. (0b) In a fresh session, on a copy of Pilot A with the existing invariant spec removed, the installed `claude` proposes rules blind. Compare them with the baseline: which it found, which it missed, which extra ones are worth keeping. The 18 rules came from an agent too, so a model of the same family may agree with them for that reason alone. Repeat 0b with a second model and compare. Who judges "close" is open (Q04). | project owner | unknown | untested |
| A03 | Existing tools do not already provide the governance layer. `[ASSUMPTION]` competitors named but not checked | medium | none | the claimed difference disappears; consider contributing or integrating instead | benchmark check of the five named tools (collection plan) | project owner | unknown | untested |
| A04 | Users will accept the `contract-change` gate without fatigue. `[ASSUMPTION]` owner's failure scenario 5 | medium | none | gate gets disabled; narrow the default contract paths | count gate stops and overrides during the pilot month | project owner | unknown | untested |
| A05 | Running the user's signed-in `claude` CLI as a subprocess stays within provider terms and plan limits. `[ASSUMPTION]` owner's reading of code.claude.com legal-and-compliance on 2026-12-05 | high | owner summary only; billing rules for the SDK and `claude -p` on plans changed several times in 2026 (support article 15036540, per the owner) | runner 1 must be dropped for API-key or local models | re-read provider terms and billing rules before every release (R02) | project owner | before every release | untested |
| A06 | Target users have Docker, OrbStack or Podman available. `[ASSUMPTION]` | low | none | the sandbox default blocks first use; the no-sandbox path matters more | record `doctor` results during the pilot | project owner | unknown | untested |
| A07 | Rules proposed from existing code will not lock bugs in as promises once they carry `to-confirm` (R07) and a source. `[ASSUMPTION]` owner's failure scenario 2 | medium | none | registries encode defects; trust in proposals drops | in the D15 step 0 comparison, note any proposed rule that describes a known defect | project owner | unknown | untested |

## Kill criteria

The owner's pilot criterion, set on Pilot A (stage 1) plus one greenfield project, has two parts. Does the tool reach on its own a registry close to the 18 rules, which are agent-proposed and still to be reviewed by the owner (the D15 step 0a baseline)? Does it catch a real promise change within a month? `[DOCUMENT]` owner decisions, 0.1 combination

The owner set the decision rule on 2026-12-05 (D18): the owner judges against the owner-reviewed baseline, matching by meaning. At least 70% of baseline rules found with at most 30% noise means continue; 40–69% means one more prompt iteration and one re-test *(proposed)*; below 40% means 0.1 narrows to `check` and a manual registry. The month counts from the pilot start (D17); a month without a `contract-change` event is "not yet observed", not failure *(proposed)*.

No criterion exists for adoption by others.

## Hypotheses to test

None. No synthetic walkthrough was run.

## Open questions

| Id | Question | Blocking | Who can answer | Status |
|---|---|---|---|---|
| Q01 | What was the last real case, in Pilot A or any other project, where an agent broke or nearly broke an intended promise, even without a registry? How was it found and what did it cost? | yes: Problems has no observed basis | project owner | open; tracked in #7 |
| Q02 | Has anyone outside the project described this problem from their own work? | yes: implementation readiness beyond the pilot | project owner, then developers outside the project | open; tracked in #8 |
| Q03 | Does the owner accept the build order in D15? | yes: ordering of 0.1 work | project owner | answered 2026-12-05: D15 confirmed with step 1 in parallel |
| Q04 | For the pilot: what counts as "close" to the owner-reviewed baseline (D15 step 0a), and who judges it? From what date is the month counted? Which result means continue, narrow to `check`, or stop? | no for D15 steps 0–1; yes for judging the pilot | project owner | answered 2026-12-05: D18 (two parts proposed) |
| Q05 | Is the API-key runner part of 0.1? The 0.1 combination lists it "second", while failure scenario 12 says "one runner at the start". Recommended (agent proposal): only the `claude` runner in 0.1, the API-key runner in 0.2. The owner has to confirm. | yes: runner scope of 0.1 | project owner | answered 2026-12-05: D16, `claude` only in 0.1 |
| Q06 | How much time can go into 0.1, and by when should the pilot start? | yes: whether the full 0.1 scope (D04, D05) fits before the pilot | project owner | answered 2026-12-05: D17, 1–2 days a week; pilot start proposed |

## Definition of Ready addendum (own)

Problems and Target group have no user evidence. Every claim about users is the owner's belief (A01). D01–D14 and R01–R08 are owner decisions from the source document, and that acceptance does not test the beliefs behind them. On 2026-12-05 the owner answered Q03–Q06 (D15–D18). The brief is ready for research (#6–#11) and for the manual A02 test (D15 step 0). It is also ready for D15 step 1 — `check`, pytest/vitest marker collection and the GitHub Action — scoped to the owner as the pilot user on Pilot A and on this repository: its need rests on documents (Pilot A's promises exist in its README and decision records with no registry guarding them; this repository's own `[INV-NN]` tests), its decisions D09, D13, D14 and R03 are active, and it needs no AI. That scope does not establish demand from anyone else (A01). Steps 2–4 are not ready: they wait for the A02 result (#11) under D18.

## Collection plan

### What was the last real case, in Pilot A or any other project, where an agent broke or nearly broke an intended promise, even without a registry?

- What decision or work needs it: Problems (A01, Q01); judging whether the pilot catches the kind of change that matters
- Who can answer it: project owner
- How: a written account of the last incident(s), using the interview note template
- Owner and by when: project owner; unknown
- Template: `.ai/specs/research/templates/interview-note.md`

### Do developers outside the project experience agents silently breaking intended rules, and what do they do about it today?

- What decision or work needs it: Target group and A01; implementation readiness beyond the pilot (Q02)
- Who can answer it: developers who build applications with AI coding agents, in the owner's first group or other candidate groups
- How: interviews asking for their last case and present workaround; no sample size set
- Owner and by when: project owner; unknown
- Template: `.ai/specs/research/templates/interview-note.md`

### What do the named comparable tools actually do, as of a checked date?

- What decision or work needs it: the claimed difference (A03)
- Who can answer it: project owner or a contributor, from the tools' public pages and repositories
- How: one benchmark check each for Anthropic/MATS agentic PBT, Spec-Driven PBT, Datadog Ephyra, Khwand GitHub App, Code-Augur. Starting links:
  - https://www.anthropic.com/research/property-based-testing
  - https://neurips.cc/virtual/2026/171477
  - https://www.datadoghq.com/blog/ai/agentic-property-based-testing-with-ephyra
  - https://arxiv.org/html/2606.18619
  - Khwand: https://dev.to/fahadhafeeezofficial/i-built-a-github-app-that-auto-generates-adversarial-tests-for-ai-written-code-heres-how-it-works-3371
- Status so far: test generation confirmed in chat 2026-12-05; governance layer not checked. No benchmark check file has been written yet, so A03 stays untested.
- Owner and by when: project owner; unknown
- Template: `.ai/specs/research/templates/benchmark-check.md`
