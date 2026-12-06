# Discovery prototype: PR check and contract-change report (E02)

- Brief: `.ai/specs/product-brief.md` (dated 2026-12-05)
- Epic: E02 — Deterministic checker: `check`, marker collection and GitHub Action (#12; stories #13–#17)
- Flow: "Future state, decided: in every PR, CI runs `check` without AI and marks contract changes." (brief, Key flows; D13)
- Revision: 003, 2026-12-06. Previous revision: [`../revision-002/`](../revision-002/README.md), kept unchanged; it links to revision-001.
- Panel report: none. The brief records that no synthetic walkthrough was run, so this prototype has no `[SYNTHETIC]` inputs.

This is a clickable simulation with fictitious data. It does not show that anyone needs the feature (A01). It is not research evidence, not a design and not production-ready, and it does not satisfy the Definition of Ready.

## What changed since revision-002

On 2026-12-06 the owner approved the #15 proposal, with fixes ([#15 comment](https://github.com/invariantly-dev/invariantly/issues/15#issuecomment-7456338012), updated to the approved text):

| Topic | Revision-002 | Revision-003 | Status |
|---|---|---|---|
| `contractChange.reasons[].kind` | proposed: `registry`, `contract-path`, `marker-removed`, `marker-unknown`, `skip-added` | **approved**: `registry`, `contract-path`, `marker-removed`, `skip-added`. `marker-unknown` is dropped because OD-02 stands. | owner decision OD-05 |
| `schemaVersion` | proposed for `check --json`, value open | **approved**: starts at `1`. It is also added to `validate --json` as an additive field, in the same PR, which is a `contract-change`. | owner decision OD-06 |
| Missing base ref (PA-10) | `Unknown git ref for --base: <ref>` locally; `fetch-depth: 0` hint in the job | **accepted**: the `fetch-depth: 0` hint appears only in the Action's job summary. The local CLI says `base ref not found; fetch it first, e.g. git fetch origin main`. | owner decision OD-07 |

Interaction changes in `index.html`:

- The terminal's unknown-ref message is now `base ref not found: <ref>; fetch it first, e.g. git fetch origin <branch>`.
- The job summary for scenario 8 shows only the `fetch-depth: 0` hint.

Nothing else changed. The prototype never emitted `marker-unknown`, so the JSON output is unchanged apart from the approved shape. `validate --json` is not simulated; OD-06 is recorded here and in #15.

## Open and reset

Open `index.html` directly in a browser (`file://`). It needs no server and makes no network request. **Reset simulation** in the Test state panel goes back to scenario 1 on the pull request screen and clears the terminal. All state is held in memory, so reloading the page also resets it.

## Simulation boundary (confirmed by the owner, 2026-12-06)

- **Actor:** the maintainer (project owner) reviewing a pull request written by a coding agent.
- **Start:** a pull request page where the `invariantly / check` job has run.
- **Success:** from the job summary alone, the maintainer can tell (a) whether every rule still has an active test and every marker names a rule, and (b) whether the PR is a `contract-change` and why. A local `invariantly check --base main` gives the same answer.
- **Screens:** `#pr` pull request checks → `#summary` job summary → `#terminal` local terminal. There is also an `#outside` boundary page and `#not-found` recovery for unknown fragments.
- **Excluded, and labelled "outside this prototype":** merging or closing the PR, adding the `contract-change` label, editing the registry or tests, `analyze`/`propose`/`generate`, the panel and the sandbox.

## Owner decisions on this flow (2026-12-06)

Source: the project owner's reviews of revisions 001 and 002, in the task conversation and in #15/#16. To change one, the owner approves a superseding decision. These are E02 decisions, not new brief rows; adding them to the brief goes through `om-discover --refresh`.

| Id | Decision | Recorded in |
|---|---|---|
| OD-01 | A contract change is **advisory** in the job for now: it does not fail the job and no label is applied (`contents: read`). Follow-ups: CODEOWNERS for contract paths; an optional `--fail-on-contract-change` flag later. | #16 comment |
| OD-02 | A marker naming an unknown rule is a **coverage failure only** (exit 1), not a contract-change reason. | #15 comment |
| OD-03 | With an invalid registry, `--base` reports **path-based** contract-change reasons only. | #15 comment |
| OD-04 | When the job's base ref is missing, the job exits 2 and its summary suggests **`fetch-depth: 0` on `actions/checkout`**. | #16 comment |
| OD-05 | The `--json` contract-change shape is approved: `contractChange: { changed: boolean, reasons: [{ kind, path, ruleId? }] }`, with `kind` ∈ `registry`, `contract-path`, `marker-removed`, `skip-added`. | #15 comment |
| OD-06 | `schemaVersion` starts at `1`. It goes in `check --json` and, as an additive field, in `validate --json`, in the same PR, which is a `contract-change`. | #15 comment |
| OD-07 | The `fetch-depth: 0` hint appears only in the Action's job summary. Locally the CLI says `base ref not found; fetch it first, e.g. git fetch origin main`. | #15 comment |

## Preserved rules and decisions (source: brief; owner: project owner; change path: owner approves a superseding row)

| Id | Status | How the prototype keeps it |
|---|---|---|
| R01 | active | Nothing in the simulation edits the registry or contract paths; fixes are outside the prototype. |
| R02 | active | The job summary states: no secrets read, no agent CLI installed. |
| R03 | active | The job summary states: no AI call. No simulated step calls one. |
| D09 | active | The registry is `invariants.yaml` format v0; an invalid registry is reported with `validate` problems. |
| D13 | active | The Action is a deterministic checker that only reports contract changes (OD-01). |
| D15 step 1 | active | Only `check`, marker collection and the Action are simulated; steps 2–4 are outside. |
| N01 | active | No hosted service or app; the PR page is a generic wireframe of a CI check. |
| N03 | active | No repair; fixes are outside the prototype. |
| Exit codes (INV-04, #13) | shipped | 0 = valid and linked; 1 = invalid registry, untested rule or unknown marker; 2 = usage or file error, including a base ref that cannot be found. |

Output without `--base` copies the shipped S01 wording (`packages/cli/src/index.ts`, `printCheck`) and the shipped `--json` fields from the README, plus the approved `schemaVersion` (OD-06).

## Assumptions

| Id | Assumption | Why it is needed | How to check |
|---|---|---|---|
| PA-01 `[ASSUMPTION]` | Human output for `--base`: `⚑ contract-change since <ref>: N reason(s)` followed by one indented line per reason, or `✔ no contract change since <ref>`. The owner approved the JSON shape (OD-05), not this wording. | S03 (#15) is not built yet. | Decide in the S03 PR. |
| PA-02 | Superseded by OD-05 and OD-06. | — | — |
| PA-03 `[ASSUMPTION]` | Job summary layout: the result; a coverage table per rule (active and skipped counts); unknown markers; the contract-change verdict with its reasons and an "Advisory … no label" note. | S04 (#16) only requires naming the rule and showing the contract change with its reasons. | Walk the prototype; decide in the S04 PR. |
| PA-04 | Superseded by OD-02. | — | — |
| PA-05 | Accepted as OD-03. | — | — |
| PA-06 | Accepted as OD-04. | — | — |
| PA-07 `[ASSUMPTION]` | Removing a rule's only guarding test fails coverage **and** gives a `marker-removed` reason. Skipping one of two guarding tests gives only `skip-added`, and coverage still passes. | Combines #13 coverage with the #15 reasons. | The owner can overrule in the S03 PR. |
| PA-08 `[ASSUMPTION]` | The PR page is a generic neutral wireframe, not a copy of any hosting product's interface. The `ci / test` row is static context. | Gives CI context without depicting a product. | — |
| PA-09 `[ASSUMPTION]` | Fictitious fixtures: an "orders" domain, rules INV-01–INV-04, contract paths `invariants.yaml`, `orders/lifecycle.ts`, `payments/**`, and PR #42 by a coding agent. | No real records may be used. | — |
| PA-10 | Accepted as OD-07. | — | — |
| PA-11 `[ASSUMPTION]` | The local message names the missing ref and puts it in the fetch example with any `origin/` prefix removed: `base ref not found: release-9; fetch it first, e.g. git fetch origin release-9`. OD-07 gives the wording for `main`; #15's acceptance criterion requires the message to name the ref. | The simulation needs a message for any ref the user types. | Decide in the S03 PR. |

## Screen and state map

| From | Action | Expected next state | Rules / decisions / assumptions |
|---|---|---|---|
| `#pr` | open | Scenario 1: job **Passed**, no contract-change pill | D13, INV-04 |
| `#pr` | Test state → choose a scenario | Job shows **Running…** for about 0.7 s, then the result; the summary shows a loading box until then | PA-03 |
| `#pr` | **Re-run check job** | Same running → result transition | — |
| `#pr` | **Details: job summary** | `#summary`, with its heading focused | PA-03 |
| `#pr` | **Merge pull request (outside this prototype)** or the link in the label note | `#outside`, with a way back | OD-01, boundary |
| `#summary` | read | Result, coverage table, unknown markers, contract-change verdict and reasons, "Advisory" note | R03, OD-01, OD-05, PA-01, PA-03 |
| `#summary` | **Reproduce locally in the terminal** | `#terminal` | — |
| `#terminal` | **Run command** with the base ref empty and `--base` on | Inline error "Enter a git ref for --base, or clear the option.", focus on the field, error announced | — |
| `#terminal` | correct and run | Output and exit code; the error clears | INV-04, PA-01 |
| `#terminal` | `--json` on | One JSON document with `schemaVersion: 1` and `contractChange`, then the exit code | OD-05, OD-06 |
| `#terminal` | base `release-9` or `origin/release-9` | `base ref not found: <ref>; fetch it first, e.g. git fetch origin release-9`, exit 2, no `fetch-depth` hint | OD-07, PA-11 |
| `#terminal` | registry `x.yaml` | `File not found: x.yaml`, exit 2 | INV-04 |
| `#terminal` | `--base` off | Shipped S01 output only, with no contract line | S01 |
| any | unknown fragment | `#not-found` with a link to `#pr` | — |
| any | **Reset simulation** | Scenario 1, `#pr`, terminal cleared, "Simulation reset…" announced | — |

Scenarios, with the expected job result and contract-change reasons:

1. Code change, all rules covered: passed; no contract change.
2. Removes the only test of a rule: failed (INV-02 has no active test); `marker-removed` INV-02 (PA-07).
3. Touches a contract path: passed; `contract-path` `orders/lifecycle.ts`.
4. Skips one guarding test: passed (INV-03 still has an active test); `skip-added` INV-03.
5. A pytest marker names an unknown rule: failed (unknown marker INV-09); no contract change (OD-02).
6. Edits a rule statement in a vitest + pytest repo: passed (12 test files, a pytest link included); `contract-path` `invariants.yaml` and `registry` INV-01.
7. Breaks the registry format: failed (`rules[3]` is missing `rationale`; tests not linked); `contract-path` only (OD-03).
8. The job's base ref cannot be found: error, exit 2, no results. The summary suggests `fetch-depth: 0` on `actions/checkout`, and only that (OD-04, OD-07).

## Verification

**Static review (2026-12-06): passed.**

- Scope: every confirmed screen and action has a destination; excluded steps go to `#outside`. No brief rule, non-goal or decision was changed; OD-01 to OD-07 are recorded above as owner decisions on this flow.
- Offline: one self-contained `index.html` with inline CSS and JS. A scan for `http(s):`, `fetch`, XHR, storage, cookies, imports, `src=`, external `href`, form `action`, `innerHTML` and `eval` found nothing. The form uses `preventDefault`, and all text is inserted through `textContent` or text nodes.
- Accessibility, checked in the markup only:
  - `lang` is set;
  - the page uses headings, links, buttons and associated labels;
  - errors are written out in text;
  - a polite live region announces changes;
  - focus outlines are visible, and focus moves to the heading after navigation;
  - the layout switches to one column below 52rem;
  - grey text is #444 or darker on white.
- Logic: a scripted run against a stub DOM passed **55 of 55** checks (`harness3.mjs`, kept outside the repository). It covered:
  - every scenario's transition from running to result, and its contract-change pill;
  - every emitted reason using only the four approved kinds and the fields `kind`, `path` and `ruleId` (all four kinds were exercised);
  - `schemaVersion: 1`;
  - the job summary showing the `fetch-depth` hint without the `git fetch` hint, and the terminal showing the `git fetch` hint without `fetch-depth`;
  - the `origin/` prefix being stripped;
  - an unknown marker not counting as a contract change;
  - navigation and focus, and recovery from an unknown fragment;
  - inline errors and their correction;
  - exit 2 for a missing file;
  - running with `--base` off;
  - Reset.

  This tests the script's logic. It is not a browser walk.

**Browser walk: not run.** `.ai/agentic.config.json` sets `browser.provider: "none"`, and `.ai/browsers/none.md` marks open, snapshot, interact and screenshot as not applicable. No other provider was used instead. These remain to be checked:

- real rendering;
- keyboard traversal and visible focus in an actual browser;
- browser back and forward across fragments;
- the narrow-viewport layout;
- screenshots.

No `evidence/` directory was produced.

## Limitations

- The local terminal always reflects the pull request branch of the selected scenario.
- Each scenario has one problem; combinations are not simulated.
- `validate --json` with `schemaVersion` (OD-06) is not simulated.
- The human `--base` wording (PA-01) and the exact message for refs other than `main` (PA-11) are still open.
