# Discovery prototype: PR check and contract-change report (E02)

- Brief: `.ai/specs/product-brief.md` (dated 2026-12-05)
- Epic: E02 — Deterministic checker: `check`, marker collection and GitHub Action (#12; stories #13–#17)
- Flow: "Future state, decided: in every PR, CI runs `check` without AI and marks contract changes." (brief, Key flows; D13)
- Revision: 001, 2026-12-06. Previous revision: none.
- Panel report: none. The brief records that no synthetic walkthrough was run ("Hypotheses to test: None"), so this prototype has no `[SYNTHETIC]` inputs.

This is a clickable simulation with fictitious data. It can't show that anyone needs the feature (A01). It isn't evidence for research, isn't a design and isn't production-ready, and it doesn't meet the Definition of Ready.

## Open and reset

Open `index.html` directly in a browser (`file://`). It needs no server and makes no network request. The **Reset simulation** button in the Test state panel returns everything to scenario 1 on the pull request screen and clears the terminal. All state is kept in memory, so reloading the page also resets it.

## Simulation boundary (confirmed by the owner on 2026-12-06)

- **Actor:** the maintainer (the project owner) reviewing a pull request written by a coding agent.
- **Start:** a pull request page where the `invariantly / check` job has run.
- **Success:** from the job summary alone, the maintainer can tell (a) whether every rule still has an active test and every marker names a rule, and (b) whether the PR is a `contract-change` and why. A local run of `invariantly check --base main` gives the same answer.
- **Screens:** `#pr` pull request checks → `#summary` job summary → `#terminal` local terminal. There's also an `#outside` boundary page and `#not-found` recovery for unknown fragments.
- **Excluded, and labelled "outside this prototype":** merging or closing the PR, adding the `contract-change` label, editing the registry or tests, `analyze`/`propose`/`generate`, the panel and the sandbox.
- **Owner choices for this simulation (2026-12-06):**
  - **Gate exit:** report only. A contract change does not change the job result or the exit code; coverage problems drive the exit code. This follows the #15 default. It is a simulation choice; the open question in #15 stays open until the implementing PR confirms it.
  - **Label:** summary only. The job needs only `contents: read` and does not apply the label. This follows the #16 default; the open question stays open.
  - **Journey:** confirmed as listed above.

## Preserved rules and decisions (source: brief, owner: project owner, change path: owner approves a superseding row)

| Id | Status | How the prototype keeps it |
|---|---|---|
| R01 | active | Nothing in the simulation edits the registry or contract paths; fixes are outside the prototype. |
| R02 | active | The job summary states: no secrets read, no agent CLI installed. |
| R03 | active | The job summary states: no AI call. No simulated step calls one. |
| D09 | active | The registry is `invariants.yaml` format v0; an invalid registry is reported with `validate` problems. |
| D13 | active | The Action is a deterministic checker that only reports. |
| D15 step 1 | active | Only `check`, marker collection and the Action are simulated. Steps 2–4 are outside. |
| N01 | active | No hosted service or app; the PR page is a generic wireframe of a CI check. |
| N03 | active | The tool never repairs anything; fixes are outside the prototype. |
| Exit codes (INV-04, #13) | shipped | 0 = valid and linked; 1 = invalid registry, untested rule or unknown marker; 2 = usage or file error, including an unknown `--base` ref (#15 AC). |

The `check` output without `--base` copies the shipped S01 wording (`packages/cli/src/index.ts`, `printCheck`) and the shipped `--json` fields (README).

## Assumptions

| Id | Assumption | Why it is needed | How to check |
|---|---|---|---|
| PA-01 `[ASSUMPTION]` | Human output for `--base` adds one line, `⚑ contract-change since <ref>: N reason(s)`, followed by one indented line per reason, or `✔ no contract change since <ref>`. | S03 (#15) is not built; the terminal needs some wording. | Decide in the S03 PR; compare with this wording. |
| PA-02 `[ASSUMPTION]` | `--json` adds `contractChange: { base, changed, reasons[] }`, where each reason has `kind` (`contract-path`, `rule-changed`, `test-removed`, `test-skipped`, `marker-added`) plus `file`, `glob`, `id` and `field` where they apply. | #15 requires the reasons as JSON fields but doesn't fix their shape. Adding fields is a public contract (BACKWARD_COMPATIBILITY.md). | Decide in the S03 PR; ask first (AGENTS.md: `--json` shape). |
| PA-03 `[ASSUMPTION]` | The job summary layout is: result, a coverage table per rule (active and skipped counts), unknown markers, then the contract-change verdict with reasons and a note that it is reported only and no label was added. | S04 (#16) requires only that the summary names the rule and shows the contract change with its reasons. | Walk the prototype; decide in the S04 PR. |
| PA-04 `[ASSUMPTION]` | Adding a test marker that names an unknown rule counts both as a coverage problem and as a contract-change reason. | The glossary counts test markers under `contract-change`; #15 lists only "guarding tests added". | Owner decision in S03. |
| PA-05 `[ASSUMPTION]` | When the registry is invalid, contract-change reasons based on file paths are still reported, but rule-level differences are not compared. | #13 says an invalid registry stops test linking; nothing says what `--base` does in that case. | Owner decision in S03. |
| PA-06 `[ASSUMPTION]` | When the job's base ref can't be found, the job fails with exit 2, gives no coverage or contract result, and the summary says so. The cause (for example a shallow checkout) is not modelled. | Combines the #15 AC (exit 2 naming the ref) with how a CI job shows an error. | S04 PR: how the Action fetches the base. |
| PA-07 `[ASSUMPTION]` | Removing a rule's only guarding test fails coverage *and* is reported as a contract-change reason. Skipping one of two guarding tests is reported only as a contract change; coverage still passes. | Combines #13 coverage with the #15 reasons. | Confirmed by reading #13/#15 together; owner can overrule. |
| PA-08 `[ASSUMPTION]` | The PR page is a generic neutral wireframe, not a copy of any hosting product's interface. The `ci / test` row is static context. | Gives the CI context without depicting a specific product. | — |
| PA-09 `[ASSUMPTION]` | The fixtures are made up: repository "orders" domain, rules INV-01–INV-04, contract paths `invariants.yaml`, `orders/lifecycle.ts`, `payments/**`, PR #42 by a coding agent. | No real records may be used. | — |

## Screen and state map

| From | Action | Expected next state | Rules / assumptions |
|---|---|---|---|
| `#pr` | open the page | Scenario 1: job **Passed**, no contract-change pill | D13, INV-04 |
| `#pr` | Test state → pick scenario | Job shows **Running…** for about 0.7 s, then its result; the summary shows a loading box until then | PA-03 |
| `#pr` | **Re-run check job** | Same running → result transition | — |
| `#pr` | **Details: job summary** | `#summary`, with the heading focused | PA-03 |
| `#pr` | **Merge pull request (outside this prototype)** or the label note link | `#outside`, with a way back | boundary |
| `#summary` | read | Result, coverage table, unknown markers, contract-change verdict and reasons | R03, PA-01–PA-07 |
| `#summary` | **Reproduce locally in the terminal** | `#terminal` | — |
| `#terminal` | **Run command** with the base ref empty and `--base` on | Inline error "Enter a git ref for --base, or clear the option."; focus moves to the field; the error is announced | — |
| `#terminal` | correct it and run | Output and exit code; the error clears | INV-04, PA-01 |
| `#terminal` | `--json` on | A single JSON document plus the exit code | PA-02 |
| `#terminal` | base `release-9` | `Unknown git ref for --base: release-9`, exit 2 | #15 AC |
| `#terminal` | registry `x.yaml` | `File not found: x.yaml`, exit 2 | INV-04 |
| `#terminal` | `--base` off | Shipped S01 output only, with no contract line | S01 |
| any | unknown fragment | `#not-found` with a link to `#pr` | — |
| any | **Reset simulation** | Scenario 1, `#pr`, terminal cleared, "Simulation reset…" announced | — |

Scenarios, with the expected job result and contract change:

1. Code change, all rules covered: passed, no contract change.
2. Removes the only test of a rule: failed (INV-02 has no active test); contract-change: guarding test removed.
3. Touches a contract path: passed; contract-change: `orders/lifecycle.ts` matches the contract path.
4. Skips one guarding test: passed (INV-03 still has an active test); contract-change: newly skipped test.
5. pytest marker names an unknown rule: failed (unknown marker INV-09); contract-change: marker added (PA-04).
6. Edits a rule statement in a vitest + pytest repo: passed (12 test files, pytest link included); contract-change: path matched and INV-01 statement changed.
7. Breaks the registry format: failed (`rules[3]` is missing `rationale`; tests not linked); contract-change: path only (PA-05).
8. Job base ref cannot be found: error, exit 2; no results (PA-06).

## Verification

**Static review (2026-12-06): passed.**

- Scope: every confirmed screen and action has a destination. Excluded steps go to `#outside`. No rule, non-goal or decision was changed.
- Offline: one self-contained `index.html` with inline CSS and JS. A scan for `http(s):`, `fetch`, XHR, storage, cookies, imports, `src=`, external `href`, form `action`, `innerHTML` and `eval` found none. The form calls `preventDefault`. All text is inserted through `textContent` or text nodes.
- Accessibility (from markup): the document language is set; the page uses headings, real links and buttons, and associated labels. Errors are shown in text ("Error: …"), not only through a border. A polite live region announces status and reset. A visible focus outline is set, and the screen heading is focused after navigation. A single-column layout applies below 52rem. Text is grey-on-white (#444 or darker).
- Logic: a scripted run against a stub DOM passed 44 of 44 checks (`harness.mjs`, kept outside the repository). It covered:
  - every scenario's running → result state and the contract-change pill;
  - fragment navigation with heading focus;
  - recovery from an unknown fragment;
  - the empty-ref error, its correction and the resubmission;
  - human and `--json` output (the JSON parses);
  - exit 2 for a bad ref and for a missing file;
  - `--base` off;
  - Reset.

  This exercises the script's logic. It is not a browser walk.

**Browser walk: not run.** `.ai/agentic.config.json` sets `browser.provider: "none"`, and `.ai/browsers/none.md` marks open/snapshot/interact/screenshot as not applicable. No other provider was substituted. These checks remain to be done:

- real rendering;
- keyboard traversal and visible focus in an actual browser;
- browser back/forward across fragments;
- the narrow-viewport layout;
- screenshots.

No `evidence/` directory was produced.

## Limitations

- The local terminal always reflects the pull request branch of the selected scenario. It does not model checking out other branches.
- The scenarios cover one problem each. Combinations (for example an untested rule together with a rule edit) aren't simulated.
- The wording and JSON shape of the contract-change report are assumptions (PA-01, PA-02), not contracts.
