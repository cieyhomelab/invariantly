# Discovery prototype: PR check and contract-change report (E02)

- Brief: `.ai/specs/product-brief.md` (dated 2026-12-05)
- Epic: E02 — Deterministic checker: `check`, marker collection and GitHub Action (#12; stories #13–#17)
- Flow: "Future state, decided: in every PR, CI runs `check` without AI and marks contract changes." (brief, Key flows; D13)
- Revision: 002, 2026-12-06. Previous revision: [`../revision-001/`](../revision-001/README.md), kept unchanged.
- Panel report: none. The brief records that no synthetic walkthrough was run, so this prototype has no `[SYNTHETIC]` inputs.

This is a clickable simulation with fictitious data. It does not show that anyone needs the feature (A01). It is not research evidence, not a design, and not production-ready, and it does not satisfy the Definition of Ready.

## What changed since revision-001

The owner reviewed revision-001 on 2026-12-06 and decided the following:

| Topic | Revision-001 | Revision-002 | Status |
|---|---|---|---|
| Gate exit and label | report only; summary only (simulation choice) | **Advisory for now**: a contract change neither fails the job nor adds a label. The summary says "Advisory". | owner decision OD-01, recorded in #16 |
| PA-01/PA-02 output shape | `contractChange { base, changed, reasons[{kind, file, glob, id, field}] }` | the owner's proposal: `contractChange { changed, reasons[{ kind, path, ruleId? }] }` with `kind` ∈ `registry`, `contract-path`, `marker-removed`, `marker-unknown`, `skip-added`, plus a top-level `schemaVersion` | **proposed, not approved**: awaiting the owner's approval in #15 |
| PA-04 unknown marker | a coverage failure and a contract-change reason | **coverage failure only** (exit 1); not a contract change | owner decision OD-02 |
| PA-05 invalid registry | assumption | **accepted**: path-based reasons only; rule-level changes are not compared | owner decision OD-03 |
| PA-06 missing base ref in the job | exit 2, with a generic hint | **accepted**: exit 2, and the message suggests `fetch-depth: 0` on `actions/checkout` | owner decision OD-04 |

Changes to the interaction in `index.html`:

- Scenario 5 (unknown pytest marker) now shows no contract change.
- Scenario 8's summary suggests `fetch-depth: 0` on `actions/checkout`.
- The `--json` output carries `schemaVersion: 1` and the proposed `contractChange` shape.
- The reason kinds are renamed to match the proposal. Removing the only test is `marker-removed`; skipping a test is `skip-added`; a rule edit is `registry` with a `ruleId`.
- The summary note now says "Advisory". Nothing else changed.

## Open and reset

Open `index.html` directly in a browser (`file://`). It needs no server and makes no network request. **Reset simulation** in the Test state panel goes back to scenario 1 on the pull request screen and clears the terminal. All state is kept in memory, so reloading the page also resets it.

## Simulation boundary (confirmed by the owner, 2026-12-06)

- **Actor:** the maintainer (the project owner) reviewing a pull request written by a coding agent.
- **Start:** a pull request page where the `invariantly / check` job has run.
- **Success:** from the job summary alone, the maintainer can tell (a) whether every rule still has an active test and every marker names a rule, and (b) whether the PR is a `contract-change` and why. A local `invariantly check --base main` gives the same answer.
- **Screens:** `#pr` pull request checks → `#summary` job summary → `#terminal` local terminal. Also an `#outside` boundary page and a `#not-found` recovery page for unknown fragments.
- **Excluded, and labelled "outside this prototype":** merging or closing the PR, adding the `contract-change` label, editing the registry or tests, `analyze`/`propose`/`generate`, the panel, and the sandbox.

## Owner decisions on this flow (2026-12-06)

Each decision comes from the project owner's review of revision-001 in the task conversation. To change one, the owner approves a superseding decision. These are decisions for E02, not new brief rows; adding them to the brief goes through `om-discover --refresh`.

| Id | Decision | Where recorded |
|---|---|---|
| OD-01 | A contract change is **advisory** in the job for now. It does not fail the job and does not apply a label; the job keeps `contents: read`. Follow-ups: (1) CODEOWNERS for contract paths, so a human review is required by the host's own rules; (2) an optional `--fail-on-contract-change` flag, later. | #16 comment |
| OD-02 | A marker naming an unknown rule is a **coverage failure only** (exit 1). It is not a contract-change reason. | here; affects S02/S03 |
| OD-03 | With an invalid registry, `--base` reports **path-based** contract-change reasons only and does not compare rule-level changes. | here; affects S03 |
| OD-04 | When the job's base ref is missing, the job exits 2 and its message **suggests `fetch-depth: 0` on `actions/checkout`**. | here; affects S03/S04 |

**Open point for #15:** the proposed `kind` list includes `marker-unknown`, but OD-02 says an unknown marker is not a contract change. The prototype never emits `marker-unknown`. Either drop the kind from the proposal or define when it applies. This is the owner's call when approving in #15.

## Preserved rules and decisions (source: brief; owner: project owner; to change: owner approves a superseding row)

| Id | Status | How the prototype keeps it |
|---|---|---|
| R01 | active | Nothing in the simulation edits the registry or contract paths; fixes are outside the prototype. |
| R02 | active | The job summary states: no secrets read, no agent CLI installed. |
| R03 | active | The job summary states: no AI call. No simulated step calls one. |
| D09 | active | The registry is `invariants.yaml` format v0; an invalid registry is reported with `validate` problems. |
| D13 | active | The Action is a deterministic checker. Under OD-01 it only reports contract changes. |
| D15 step 1 | active | Only `check`, marker collection and the Action are simulated; steps 2–4 are outside. |
| N01 | active | No hosted service or app; the PR page is a generic wireframe of a CI check. |
| N03 | active | No repair; fixes are outside the prototype. |
| Exit codes (INV-04, #13) | shipped | 0 = valid and linked; 1 = invalid registry, untested rule or unknown marker; 2 = usage or file error, including an unknown `--base` ref. |

Output without `--base` copies the shipped S01 wording (`packages/cli/src/index.ts`, `printCheck`) and the shipped `--json` fields (README). `schemaVersion` is new and proposed (PA-02).

## Assumptions

| Id | Assumption | Why it is needed | How to check |
|---|---|---|---|
| PA-01 `[ASSUMPTION]` | Human output for `--base` adds `⚑ contract-change since <ref>: N reason(s)` followed by one indented line per reason, or `✔ no contract change since <ref>`. **Not approved.** | S03 (#15) is not built. | Owner approval in #15. |
| PA-02 `[ASSUMPTION]` | `--json` adds a top-level `schemaVersion` (simulated as `1`) and `contractChange: { changed: boolean, reasons: [{ kind, path, ruleId? }] }`, where `kind` ∈ `registry`, `contract-path`, `marker-removed`, `marker-unknown`, `skip-added`. This is the owner's proposal. **Not approved.** The starting value of `schemaVersion` is not decided. | #15 requires the reasons as JSON fields. Adding fields is a public contract (BACKWARD_COMPATIBILITY.md; AGENTS.md asks first). | Owner approval in #15; see the open point above. |
| PA-03 `[ASSUMPTION]` | The job summary layout: result; a coverage table per rule (active and skipped counts); unknown markers; the contract-change verdict with reasons and the "Advisory … no label" note. | S04 (#16) only requires naming the rule and showing the contract change with its reasons. | Walk the prototype; decide in the S04 PR. |
| PA-04 | Superseded by OD-02. | — | — |
| PA-05 | Accepted as OD-03. | — | — |
| PA-06 | Accepted as OD-04. Not modelled: the cause of the missing ref, and whether the local CLI also prints the `actions/checkout` hint outside Actions. That second point remains PA-10. | — | — |
| PA-07 `[ASSUMPTION]` | Removing a rule's only guarding test fails coverage **and** gives a `marker-removed` reason. Skipping one of two guarding tests only gives `skip-added`, and coverage still passes. | Combines #13 coverage with the #15 reasons. | The owner can overrule in #15. |
| PA-08 `[ASSUMPTION]` | The PR page is a generic neutral wireframe, not a copy of any hosting product's interface. The `ci / test` row is static context. | Gives CI context without depicting a product. | — |
| PA-09 `[ASSUMPTION]` | Fictitious fixtures: an "orders" domain, rules INV-01–INV-04, contract paths `invariants.yaml`, `orders/lifecycle.ts`, `payments/**`, and PR #42 by a coding agent. | No real records may be used. | — |
| PA-10 `[ASSUMPTION]` | The `fetch-depth: 0` hint appears in the Action's job summary. The local terminal keeps the plain `Unknown git ref for --base: <ref>` message. | OD-04 is about the job; the CLI may not know it runs in Actions. | Decide in the S03/S04 PRs. |

## Screen and state map

| From | Action | Expected next state | Rules / decisions / assumptions |
|---|---|---|---|
| `#pr` | open | Scenario 1: job **Passed**, no contract-change pill | D13, INV-04 |
| `#pr` | Test state → choose a scenario | Job **Running…** for about 0.7 s, then the result; the summary shows a loading box until then | PA-03 |
| `#pr` | **Re-run check job** | Same running → result transition | — |
| `#pr` | **Details: job summary** | `#summary`, with its heading focused | PA-03 |
| `#pr` | **Merge pull request (outside this prototype)** or the label-note link | `#outside`, with a way back | OD-01, boundary |
| `#summary` | read | Result, coverage table, unknown markers, contract-change verdict and reasons, "Advisory" note | R03, OD-01, PA-01–PA-03 |
| `#summary` | **Reproduce locally in the terminal** | `#terminal` | — |
| `#terminal` | **Run command** with the base ref empty and `--base` on | Inline error "Enter a git ref for --base, or clear the option.", focus on the field, error announced | — |
| `#terminal` | correct the ref and run | Output and exit code; the error clears | INV-04, PA-01 |
| `#terminal` | `--json` on | One JSON document with `schemaVersion` and `contractChange`, then the exit code | PA-02 |
| `#terminal` | base `release-9` | `Unknown git ref for --base: release-9`, exit 2 | #15 AC, PA-10 |
| `#terminal` | registry `x.yaml` | `File not found: x.yaml`, exit 2 | INV-04 |
| `#terminal` | `--base` off | Shipped S01 output only, no contract line | S01 |
| any | unknown fragment | `#not-found` with a link to `#pr` | — |
| any | **Reset simulation** | Scenario 1, `#pr`, terminal cleared, "Simulation reset…" announced | — |

The scenarios, with the expected job result and contract-change reasons:

1. Code change, all rules covered: passed; no contract change.
2. Removes a rule's only test: failed (INV-02 has no active test); `marker-removed` INV-02 (PA-07).
3. Touches a contract path: passed; `contract-path` `orders/lifecycle.ts`.
4. Skips one guarding test: passed (INV-03 still has an active test); `skip-added` INV-03.
5. pytest marker names an unknown rule: failed (unknown marker INV-09); **no contract change** (OD-02).
6. Edits a rule statement (vitest + pytest repo): passed (12 test files, pytest link included); `contract-path` `invariants.yaml` and `registry` INV-01.
7. Breaks the registry format: failed (`rules[3]` is missing `rationale`; tests not linked); `contract-path` only (OD-03).
8. The job's base ref cannot be found: error, exit 2; no results; the summary suggests `fetch-depth: 0` on `actions/checkout` (OD-04).

## Verification

**Static review (2026-12-06): passed.**

- **Scope:** every confirmed screen and action has a destination. Excluded steps go to `#outside`. No brief rule, non-goal or decision was changed. OD-01 to OD-04 are recorded above as owner decisions on this flow.
- **Offline:** one self-contained `index.html` with inline CSS and JS. A scan for `http(s):`, `fetch`, XHR, storage, cookies, imports, `src=`, external `href`, form `action`, `innerHTML` and `eval` found none. The form calls `preventDefault`, and all text goes in through `textContent` or text nodes.
- **Accessibility (judged from the markup):**
  - `lang` is set; there are real headings, links, buttons and associated labels.
  - Errors are written out in text, not only shown by a border.
  - A polite live region announces changes.
  - The focus outline is visible, and the heading takes focus after navigation.
  - The layout collapses to one column below 52rem.
  - Text is grey (#444 or darker) on white.
- **Logic:** a scripted run against a stub DOM passed **47 of 47** checks (`harness2.mjs`, kept outside the repository). It covered:
  - every scenario's running → result transition and contract-change pill, with scenario 5 now showing no contract change;
  - the OD-04 `fetch-depth: 0` hint;
  - fragment navigation with heading focus;
  - recovery from an unknown fragment;
  - the empty-ref error, its correction and the resubmission;
  - human output;
  - the `--json` shape (`schemaVersion`; `contractChange` keys exactly `changed,reasons`; a `registry` reason that carries `ruleId`);
  - exit 2 for a bad ref and for a missing file;
  - `--base` off;
  - Reset.

  This tests the script's logic. It is not a browser walk.

**Browser walk: not run.** `.ai/agentic.config.json` sets `browser.provider: "none"`, and `.ai/browsers/none.md` marks open, snapshot, interact and screenshot as not applicable. No other provider was substituted. Still to check:

- real rendering;
- keyboard traversal and visible focus in an actual browser;
- browser back and forward across fragments;
- the narrow-viewport layout;
- screenshots.

No `evidence/` directory was produced.

## Limitations

- The local terminal always reflects the pull request branch of the selected scenario.
- Each scenario has one problem; combinations are not simulated.
- The `--base` wording and the JSON shape are proposals (PA-01, PA-02) until the owner approves them in #15.
