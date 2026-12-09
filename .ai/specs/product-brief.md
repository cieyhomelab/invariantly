# invariantly — product brief

- Date: 2026-12-05 (refreshed 2026-12-05 with the E01 research results; refreshed 2026-12-06: Q02 blocking split by scope; refreshed 2026-12-07: D15 step 1 built, interviews 1–2 for #32, E02 decisions D19–D20, pilot order D21, Q07, pilot and A02 status; refreshed 2026-12-09: the owner's own case updates Q01 and A01′)
- Mode: own (the product exists at 0.0.x but has no known users yet); Owner: project owner (cieyhomelab maintainer); Pass: full, first drafted without interview answers on the owner's request to continue on assumptions; refreshed with the owner's written answer to Q01, a benchmark of five tools and the owner's review of the Pilot A rules; refreshed 2026-12-07 with two interviews outside the project and the owner's answers on pilot start, A02 and OD-01; refreshed 2026-12-09 with the owner's own case (hard-coded local path in a shared skill).
- Evidence basis: four owner sources, two interviews outside the project, one benchmark. (1) The owner's scenario analysis of 2026-12-05, which records decisions and beliefs. (2) The owner's written answer to Q01: no case of an agent breaking or nearly breaking an intended promise; superseded on 2026-12-09 by (6). (3) The owner's review of the 18 agent-proposed Pilot A rules, recorded as counts only; Pilot A is a private project and its rule texts stay outside this repository. (4) Two interviews on 2026-12-07 with two different developers outside the project (#32); interview 2 had poor audio, with key answers confirmed by repetition. (5) A check of five comparable tools from public pages on 2026-12-05. (6) The owner's own case, recorded 2026-12-09: an agent hard-coded a local path into a skill meant to be shared; it is the owner's account, not an outside interview, and does not count toward #32. Also the repository. No usage data. Neither outside interviewee described an intended rule being broken; the only first-hand broken intended rule is the owner's own (6). Most consequential untested belief: teams have rules they believe are enforced that are not (A01′); interviews (#32) and the pilot month are its tests.
- Coverage: 70 claims — 55 sourced (interview 7, data 0, document 43, product 4, benchmark 1), 0 synthetic, 15 assumed; 2 entries on the collection plan. These are tagged lines, not independent evidence: the interview lines come from three people (the owner, in two accounts, and two developers outside the project), the document lines are almost all owner decisions or the owner's review, and the benchmark is one check of five tools. Recounted on 2026-12-07 with the counting rule; the earlier header said 57 / 14 assumed where the same rule gives 58 / 15. 2026-12-09: +1 interview line (owner's own case).
- Synthetic hypotheses outside Coverage: 0
- Definition of Ready signed by: not yet signed for the whole 0.1. Problems and Target group beyond the owner's own pilot have weak first-hand support (two interviews, no broken intended rule described; A01′). D15 step 1 is built (#13–#17 closed, 2026-12-07). Ready for: the A02 blind run (#11, not run as of 2026-12-07) and the remaining #32 interviews. The pilot (not started as of 2026-12-07) follows #11: Pilot A first needs its registry and marked tests (D21). Steps 2–4 wait for the A02 result (#11) and for release gate R1 (#32, Q02).
- Sources: `.ai/specs/research/decisions/2026-12-05-owner-decisions.md`; `.ai/specs/research/decisions/2026-12-07-owner-decisions.md`; `.ai/specs/research/interviews/2026-12-05-owner-last-case.md`; `.ai/specs/research/interviews/2026-12-09-owner-case-hardcoded-path.md`; `.ai/specs/research/interviews/2026-12-07-developer-01.md`; `.ai/specs/research/interviews/2026-12-07-interview-02-developer.md`; `.ai/specs/research/2026-12-05-pilot-a-baseline-summary.md`; `.ai/specs/research/benchmarks/2026-12-05-comparable-tools.md`; `.ai/specs/research/interviews/interview-guide.md`; `.ai/prototypes/discovery/pr-check-contract-change/revision-003/README.md`; `README.md`; `invariants.yaml`; `docs/format.md`; `SECURITY.md`; `packages/cli/package.json`

## Decision summary

The current decision is what goes into 0.1, in what order, and what result would make the owner continue or turn back. The product's form and the 0.1 contents are owner decisions (D01–D14). The owner confirmed the build order on 2026-12-05 (D15), with step 1 starting now in parallel with the A02 test. Only the `claude` runner is in 0.1; the API-key runner moves to 0.2 (D16). The budget is 1–2 days a week (D17), and the A02 result has a decision rule (D18).

Who has the problem is not established. The owner first reported no case of their own (A01); on 2026-12-09 they recorded one: an agent hard-coded a local path into a skill meant to be shared, the skill worked, and the path was caught by chance in review. The rule was then written into the agent's lessons file, CLAUDE.md and AGENTS.md, which nothing checks deterministically — the A01′ pattern, first-hand but from the owner only. Desk research reframed the question as A01′: rules a team believes are enforced that are not. Two developers outside the project were interviewed on 2026-12-07 (#32). Neither described an intended rule being broken. One relies on tests written by the same agent as the only signal, and a green suite hid unplanned functionality; the other keeps rules only implicitly and periodically has an agent extract emerging rules into AGENTS.md or a skill. Both work solo. The interviewer rated developer 01 (implicit rules) weak and developer 02 (unplanned functionality) weak to moderate for A01′. Both ratings are preliminary. The one outside case (unplanned functionality hidden by agent-written tests) is not a broken promise, and `check` as built would not flag it: new functionality with new unmarked tests touches no registry, contract path, marker or skip. At least one more interview is planned (#32, 3–5).

D15 step 1 is built: `check` with vitest and pytest markers, `check --base` with contract-change reasons, and a GitHub Action that runs it without AI (#13–#17, `@invariantly/cli` 0.0.3). The Action has no release tag yet. A contract change is advisory in the job for the pilot: it does not fail the job and no label is applied (D19, OD-01). The owner keeps "a promise change always reaches a human" as the 0.1 goal and reviews the advisory setting after the pilot month (D20). The pilot has not started: `check` does not run in Pilot A's CI yet (owner, 2026-12-07), so the D18 month has not begun (D17).

The rest of 0.1 is broad: `analyze`/`propose`, `generate`, the panel and the sandbox (see Scope), on a budget of 1–2 days a week (D17). These steps wait for the A02 blind run (#11). Its scoring rule was preregistered on 2026-12-07, and the run is still pending. Agent-driven features also wait for release gate R1 (#32, Q02). The interview decision criterion remains open (Q07). Below 40% of the 17 baseline rules found, 0.1 narrows to `check` and a manual registry (D18).

The uncertainties most likely to change the plan are whether anyone besides the owner needs this (A01′) and whether agents can propose rules close to the owner-reviewed baseline (A02). A03 is not contradicted for the five checked tools; one interviewee suggested that skills and scheduled agent workflows could deliver part of the value without a dedicated tool.

Next: the owner runs the blind A02 test (#11) and completes the #32 interviews. Only after #11 does Pilot A get its `invariants.yaml` and marked tests, and then `check` in its CI starts the pilot (D21, D17). How the #32 accounts will be judged is decided when the interviews are done (Q07). Release gate R1 holds until #32 is done.

## Vision

Developers who build with AI coding agents can see and approve every change to the promises their application makes, while agents stay free to change how those promises are kept. This is the owner's intended direction, not a demonstrated benefit. `[DOCUMENT]` README.md; D01

## Target group and stakeholders

- Customer (pays): none. The product is free and open source under Apache-2.0. `[DOCUMENT]` D01, D07
- User (uses): the owner's chosen first group is solo developers working with AI agents. Other candidates are teams with human review, autonomous agent pipelines, open-source maintainers receiving AI PRs, and regulated companies (later). No user from any group has been observed. `[ASSUMPTION]` owner's assessment in the scenario analysis, axis 4; see A01
- Target codebases: domain logic (states, roles, permissions, history) in Python or TypeScript; brownfield with documentation first, then greenfield with a specification. `[DOCUMENT]` owner decisions, 0.1 combination
- Stakeholders: the coding-agent providers whose terms bound how invariantly may run their CLIs. `[DOCUMENT]` D10
- Decider for scope decisions: project owner (cieyhomelab maintainer)

## Problems, with evidence

- No observed case of an intended promise being broken is recorded; the one outside case (developer 02, below) is unplanned functionality, not a broken promise. The starting point is an invariant-spec guide for Pilot A with 18 rules. It describes a planned registry (`invariants.md`), a planned `@pytest.mark.invariant` marker, a planned `check_invariants.py` checker and a planned `contract-change` label; none of them is implemented. `[DOCUMENT]` scenario analysis, "starting point", via the decision record
- The 18 rules were proposed by an AI agent on 2026-12-03. The registry spec is a draft and is not implemented; owner decisions T1–T5 on it are pending. It therefore shows the method as designed for one project, not as used. It does not show a problem that occurred, or that others need the tool. `[DOCUMENT]` owner correction, 2026-12-05
- The owner reviewed the 18 rules on 2026-12-05: 11 kept as written, 6 reworded because they described the current shape of the code rather than a promise, 1 dropped as an engineering standard rather than a product promise, and 1 rule added by owner decision from an open question in the spec. `[DOCUMENT]` `.ai/specs/research/2026-12-05-pilot-a-baseline-summary.md`
- Asked for the last real case, in Pilot A or any other project, where an agent broke or nearly broke an intended promise, the owner reported none. `[INTERVIEW]` project owner, written answer, `.ai/specs/research/interviews/2026-12-05-owner-last-case.md`
- The "no case" answer has three readings the note cannot separate: it is rare in the owner's projects; existing tests, review and agent instructions catch it; or it happened unnoticed because nothing records the promises. `[ASSUMPTION]` interpretation in `.ai/specs/research/interviews/2026-12-05-owner-last-case.md`; A01
- Update 2026-12-09: the owner now has a case. An agent writing a skill meant to be generic and used by several people hard-coded a path to the owner's local disk, assuming silently that it would run only locally. The skill worked, so nothing signalled a problem; the owner noticed the path by chance while reviewing the skill's files. Cost: time (full rewrite and recheck). Afterwards the rule ("generic, no local paths") went into the agent's lessons file, and such rules usually also go into CLAUDE.md and AGENTS.md — instructions to the agent that nothing checks deterministically. The rule itself is checkable (e.g. a test that fails on an absolute local path in a skill file). `[INTERVIEW]` project owner, 2026-12-09, `.ai/specs/research/interviews/2026-12-09-owner-case-hardcoded-path.md` (owner's account; not a #32 interview)
- Belief: solo developers working with AI agents find that an agent quietly breaks the rules they set. `[ASSUMPTION]` owner's assessment, axis 4; A01, Q01
- Belief: teams with human review spend too much effort reading whole diffs to find promise changes. `[ASSUMPTION]` owner's assessment, axis 4; A01
- A developer outside the project (configuration work at a large organisation, agent workflows in private projects) described no case of an agent changing behaviour it should not have; they hold no explicit rules beyond CI tests, and every week or two have an agent review recent PRs and list emerging rules, which go into AGENTS.md or a skill. `[INTERVIEW]` developer 01, 2026-12-07, `.ai/specs/research/interviews/2026-12-07-developer-01.md`
- In private projects the same developer has a second agent on a different model review each PR, accepts a PR when tests cover it and pass, and lets the agent merge small low-impact PRs itself; in an unfamiliar stack they say they cannot judge the code. `[INTERVIEW]` developer 01, 2026-12-07
- A solo developer whose code is about 98% agent-written described an agent adding unplanned functionality together with its own tests; the suite stayed green and the change was noticed only when checking the finished result, at a cost of time and a full rerun. The interviewer classed it as scope creep, not a broken intended rule, and rated it weak to moderate for A01′. `[INTERVIEW]` developer 02, 2026-12-07, `.ai/specs/research/interviews/2026-12-07-interview-02-developer.md` (poor audio; key points confirmed by repetition)
- The same developer looks at code only when tests fail. `[INTERVIEW]` developer 02, 2026-12-07

## Product and how it stands out

- What it is: a local tool that keeps a registry of an application's promises, links each to tests, and gates changes to them through a human. See Scope. `[DOCUMENT]` D13, README.md
- Today it validates the registry format (`validate`, format v0, exit codes 0/1/2) and runs `check`: every rule needs an active `[INV-NN]` vitest test or pytest marker, and `--base` reports contract-change reasons (`registry`, `contract-path`, `marker-removed`, `skip-added`). A GitHub Action runs `check` without AI; no release tag contains it yet. `[PRODUCT]` README.md, packages/cli/package.json (0.0.3), action.yml
- One interviewee objected that part of the value could be delivered by skills and scheduled agent workflows, without a dedicated tool. `[INTERVIEW]` developer 01, 2026-12-07; A03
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
- During the pilot the contract-change report is advisory (OD-01); the outcome above stays the 0.1 goal and the setting is reviewed after the pilot month. `[DOCUMENT]` D19, D20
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

  Only the `claude` runner is in 0.1 (D16). Build order: D15 — step 1 (`check`, marker collection, the Action) is built (#13–#17 closed 2026-12-07); steps 2–4 wait for the A02 result and may be dropped from 0.1 under D18.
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

- Current state: a user writes `invariants.yaml` by hand, runs `invariantly validate`, and runs `invariantly check` (optionally `--base <ref>`) locally or through the Action to see rules without an active test, markers naming unknown rules, and contract-change reasons. `[PRODUCT]` README.md, action.yml
- Current state (this repository): its own CI runs the check Action on every pull request. `[PRODUCT]` .github/workflows/ci.yml (#17)
- Current state (pilot): `check` does not run in Pilot A's CI yet, so the pilot month has not started. `[DOCUMENT]` owner answer, 2026-12-07, om-discover refresh session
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
| D19 | 2026-12-06 | E02 design decisions OD-01 … OD-07 for `check --base` and the Action: contract change advisory in the job, no label (OD-01); an unknown-rule marker is a coverage failure only (OD-02); invalid registry → path-based reasons only (OD-03); missing base ref → exit 2 with a `fetch-depth: 0` hint in the job summary only (OD-04, OD-07); the `contractChange` `--json` shape (OD-05); `schemaVersion` 1 (OD-06). | taken while reviewing the E02 prototype; the prototype README asked for them to enter the brief | project owner | active | OD-01: after the pilot month (D20); others unknown | owner approves a superseding row | `[DOCUMENT]` `.ai/specs/research/decisions/2026-12-07-owner-decisions.md`; #15, #16 comments | none |
| D20 | 2026-12-07 | OD-01 is an interim pilot setting: "a change to a promise always reaches a human" stays the 0.1 goal; the advisory report is reviewed after the pilot month using the A04 count. | Gate fatigue (A04) is untested; the pilot month counts gate stops. Agent recommendation, chosen by the owner over rewording the outcome to "reported visibly on the PR". | project owner | active | after the pilot month (D17, D18) | owner approves a superseding row | `[DOCUMENT]` `.ai/specs/research/decisions/2026-12-07-owner-decisions.md` | none |
| D21 | 2026-12-07 | Pilot A gets its `invariants.yaml` and marked tests only after the A02 blind run (#11); the pilot (D17) starts when `check` then runs in Pilot A's CI. | Keeps the blind copy free of a registry; #11 needs no code. Chosen by the owner from options the agent laid out (registry before #11, after, or in parallel). | project owner | active | when #11 is run | owner approves a superseding row | `[DOCUMENT]` `.ai/specs/research/decisions/2026-12-07-owner-decisions.md` | none |

## Riskiest assumptions

| Id | Assumption | Importance | Evidence today | If false | Smallest test | Owner | By when | Result |
|---|---|---|---|---|---|---|---|---|
| A01 | Developers working with AI agents have domain promises silently broken often enough, and at enough cost, to adopt a registry + gate. `[ASSUMPTION]` owner's assessment | high | the owner's own answer (2026-12-05): no case reported; three readings, none ruled out (`.ai/specs/research/interviews/2026-12-05-owner-last-case.md`); updated 2026-12-09: one owner case (hard-coded local path in a shared skill), see A01′. No account from anyone outside the project yet | the product has no audience beyond its author; scope should shrink | interviews with developers outside the project about their last case, using `.ai/specs/research/interviews/interview-guide.md` (#8); during the pilot month, count `contract-change` events and caught violations (D18) | project owner | unknown | unconfirmed (secondary sources only). Desk research for #8 closed 2026-12-06: five secondary sources (owner last-case note; `.ai/specs/research/sources/2026-12-06-public-source-ai-coding-podcast.md`, `…-public-sources-the5-channel.md`, `…-public-sources-agentic-review.md`, `…-private-training-materials-a01.md`) give no strong first-hand case; strong signal that human review capacity is rationed and teams route attention by risk; evidence points to reframing as A01′. Not validated |
| A01′ | Teams have rules they believe are enforced (by CI, tests or review) that are not deterministically enforced, or are silently unenforced, and this matters enough to adopt a registry + gate. `[ASSUMPTION]` proposed reframing of A01 from desk research, 2026-12-06 | high | secondary sources (see A01); two first-hand interviews on 2026-12-07 (`.ai/specs/research/interviews/2026-12-07-developer-01.md`, `…-interview-02-developer.md`): neither described an intended rule broken; one had a green agent-written suite hide unplanned functionality, the other keeps rules only implicitly and has an agent extract them periodically. Both interviewees work solo, while A01′ is about teams; neither interview covered all A01′ questions in #32. Owner's own case, 2026-12-09 (`.ai/specs/research/interviews/2026-12-09-owner-case-hardcoded-path.md`): an intended rule (shared skills are generic, no local paths) was broken silently, passed the only check (the skill worked), was caught by chance in review, and was then written into the lessons file, CLAUDE.md and AGENTS.md, which nothing checks deterministically — a first-hand instance of the A01′ mechanism, from the owner only and in a solo setting | the gate has no felt need; scope should shrink further | interview 3–5 developers outside the project with the A01′ questions in `.ai/specs/research/interviews/interview-guide.md` (#32); decision: continue / reframe again / narrow 0.1 | project owner | unknown | testing: 2 of 3–5 outside interviews; interviewer rated weak and weak to moderate; one owner case (2026-12-09) shows the mechanism first-hand but is not an outside interview and does not count toward #32; not validated |
| A02 | Agents can derive, from a documented repo, a registry close to an owner-reviewed one. `[ASSUMPTION]` owner's pilot hypothesis | high | baseline ready: 17 owner-reviewed rules plus 1 owner-added rule scored separately (`.ai/specs/research/2026-12-05-pilot-a-baseline-summary.md`). Scoring rule pre-registered on #11, 2026-12-07 (found / partial 0.5 / missed; coverage over 17; blind A/B scoring; a gap ≥ 20 pp between models is reported). Not run as of 2026-12-07 (owner) | the analyze/propose half of the product does not deliver; `check` + a manual registry remain | D15 step 0b (#11): in a fresh session, on a copy of Pilot A with the existing invariant spec removed (also from the copy's git history, so the model cannot read it), the installed `claude` proposes rules blind. Compare them with the baseline by meaning: which it found, which it missed, which extra ones are worth keeping; score the owner-added rule separately. The 18 rules came from an agent too, so a model of the same family may agree with them for that reason alone. Repeat with a second model. Judged under D18. Reject tautological tests (test asserts what the code does, not the rule) (added 2026-12-06, `.ai/specs/research/sources/2026-12-06-public-sources-agentic-review.md`) | project owner | unknown | untested |
| A03 | Existing tools do not already provide the governance layer. `[ASSUMPTION]` owner's comparison; five named tools checked | medium | none of the five checked tools describes a registry with sources, contract paths or a human gate; public pages only, Spec-Driven PBT from its abstract (`.ai/specs/research/benchmarks/2026-12-05-comparable-tools.md`) | the claimed difference disappears; consider contributing or integrating instead | wider search beyond the five tools, for example architecture-rule tools and code-owner or policy tools (collection plan) | project owner | unknown | not contradicted for the five checked tools; wider search open |
| A04 | Users will accept the `contract-change` gate without fatigue. `[ASSUMPTION]` owner's failure scenario 5 | medium | none | gate gets disabled; narrow the default contract paths | count gate stops and overrides during the pilot month; while OD-01 keeps the report advisory, count contract-change reports and how many the owner acted on (D20); the only pilot user is the owner, so this cannot show fatigue in anyone else | project owner | unknown | untested |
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
| Q01 | What was the last real case, in Pilot A or any other project, where an agent broke or nearly broke an intended promise, even without a registry? How was it found and what did it cost? | yes: Problems has no observed basis | project owner | answered 2026-12-05: no case reported (`.ai/specs/research/interviews/2026-12-05-owner-last-case.md`); #7 closed. Updated 2026-12-09: the owner now has a case — an agent hard-coded a local path into a shared skill, caught by chance in review; cost: time (`.ai/specs/research/interviews/2026-12-09-owner-case-hardcoded-path.md`) |
| Q02 | Has anyone outside the project described this problem from their own work? | no | project owner, then developers outside the project | open, partly answered: two developers outside the project interviewed on 2026-12-07; neither described a broken intended rule; one described unplanned functionality hidden by agent-written tests. More interviews tracked in #32 (A01′) |
| Q03 | Does the owner accept the build order in D15? | yes: ordering of 0.1 work | project owner | answered 2026-12-05: D15 confirmed with step 1 in parallel |
| Q04 | For the pilot: what counts as "close" to the owner-reviewed baseline (D15 step 0a), and who judges it? From what date is the month counted? Which result means continue, narrow to `check`, or stop? | no for D15 steps 0–1; yes for judging the pilot | project owner | answered 2026-12-05: D18 |
| Q05 | Is the API-key runner part of 0.1? The 0.1 combination lists it "second", while failure scenario 12 says "one runner at the start". Recommended (agent proposal): only the `claude` runner in 0.1, the API-key runner in 0.2. The owner has to confirm. | yes: runner scope of 0.1 | project owner | answered 2026-12-05: D16, `claude` only in 0.1 |
| Q06 | How much time can go into 0.1, and by when should the pilot start? | yes: whether the full 0.1 scope (D04, D05) fits before the pilot | project owner | answered 2026-12-05: D17, 1–2 days a week; pilot starts when step 1 runs in Pilot A's CI |
| Q07 | Which accounts from the #32 interviews mean continue, reframe A01′ again, or narrow 0.1? | yes: the A01′ verdict and release gate R1; not D15 steps 0–1 or the pilot | project owner | open; the owner chose on 2026-12-07 to decide this when #32 is done |

## Definition of Ready addendum (own)

Problems and Target group have no user evidence. Every claim about users is the owner's belief (A01), and the owner's own answer to Q01 reports no case. A02 now has a baseline and A03 is not contradicted for five checked tools; neither of these is evidence of the problem. D01–D14 and R01–R08 are owner decisions from the source document, and that acceptance does not test the beliefs behind them. On 2026-12-05 the owner answered Q03–Q06 (D15–D18). The brief is ready for research (#8) and for the blind A02 run (#11, D15 step 0b). It is also ready for D15 step 1 — `check`, pytest/vitest marker collection and the GitHub Action — scoped to the owner as the pilot user on Pilot A and on this repository: its need rests on documents (Pilot A's promises exist in its README and decision records with no registry guarding them; this repository's own `[INV-NN]` tests), its decisions D09, D13, D14 and R03 are active, and it needs no AI. That scope does not establish demand from anyone else (A01). Steps 2–4 are not ready: they wait for the A02 result (#11) under D18.

Update 2026-12-07: step 1 is built (#13–#17 closed) and this repository's CI runs the Action. The pilot has not started, because `check` does not run in Pilot A's CI yet, and #11 has not been run (owner, 2026-12-07). Two of the 3–5 #32 interviews are recorded; they give weak first-hand support for A01′ and do not yet answer Q02. Problems and Target group therefore remain unready beyond the owner's pilot. Ready for: the #11 blind run and the remaining #32 interviews; after #11, Pilot A's registry and markers, then the pilot (D21). No new delivery item is ready: steps 2–4 still wait for #11 and release gate R1.

Update 2026-12-09: the owner recorded a first-hand case of the A01′ mechanism (Q01, A01′). It is the owner's own account, so it does not answer Q02, does not count toward #32 and does not change readiness: Problems and Target group stay unready beyond the owner's pilot, and #32 still needs at least one more outside interview.

Release gate R1 — before agent-driven features of 0.1 or any public announcement: #32 (A01′ interviews) done and Q02 answered via `om-discover --refresh`. Reason: D15 starts step 1 (`check`, marker collection, GitHub Action) now because it needs no AI and is useful whatever the evidence shows; D17 starts the pilot when step 1 runs in Pilot A's CI. Neither needs Q02; work beyond the pilot does.

## Collection plan

### Do developers outside the project experience agents silently breaking intended rules, and what do they do about it today?

- What decision or work needs it: Target group and A01; implementation readiness beyond the pilot (Q02)
- Who can answer it: developers who build applications with AI coding agents, in the owner's first group or other candidate groups
- How: interviews asking for their last case and present workaround, following `.ai/specs/research/interviews/interview-guide.md`; #32 sets 3–5 interviews with the A01′ questions; 2 recorded on 2026-12-07
- Owner and by when: project owner; unknown
- Template: `.ai/specs/research/templates/interview-note.md`

### Which tools beyond the five checked ones already provide a registry, contract paths or a human gate on promise changes?

- What decision or work needs it: the claimed difference (A03); the five named tools were checked on 2026-12-05 and none describes the governance layer
- Who can answer it: project owner or a contributor, from public pages and repositories
- How: a wider search, for example architecture-rule tools and code-owner or policy tools; one benchmark check per tool found
- Owner and by when: project owner; unknown
- Template: `.ai/specs/research/templates/benchmark-check.md`
