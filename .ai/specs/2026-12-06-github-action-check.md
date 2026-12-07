# A GitHub Action runs `invariantly check` on every pull request without AI

Extends: .ai/specs/2026-12-06-check-base-contract-change.md

Source: issue #16 (E02-S04, epic #12, depends on #14 and #15, both merged). Design authority: `.ai/specs/product-brief.md` (D09, D13, D15 step 1, N01, R01, R02, R03), the owner decision on #16 of 2026-12-06 (contract change is advisory; no label; `contents: read` only; a missing base ref exits `2` with a `fetch-depth: 0` hint), `BACKWARD_COMPATIBILITY.md` and the capability files under `.ai/specs/capabilities/`.

## 📝 TLDR

A maintainer who wants invariantly to gate pull requests today has to write their own workflow steps: install the CLI, work out the base ref, fetch enough history, and read the `--json` output. Proposed: this repository ships a composite GitHub Action (`action.yml` at the root). One `uses:` step after `actions/checkout` with `fetch-depth: 0` runs `invariantly check --base <the PR's base>` from a pinned `@invariantly/cli` version. The step fails the job on coverage problems and writes the result, including an **advisory** contract-change section, to the job summary. It needs only `contents: read`, reads no secret, and makes no AI call (D13, R02, R03).

## 📝 Problem Statement

- D13 and the brief's future state ("in every PR, CI runs `check` without AI and marks contract changes") call for a deterministic CI gate. `check --base` (#15) produces the report, but nothing puts it in a pull request.
- Without an Action every adopter hand-writes the same fragile steps. The common mistake is the shallow default checkout, which can make `--base` exit `2`.
- #17 (this repository's own CI) and the owner's Pilot A (D17 starts the pilot "when step 1 runs in Pilot A's CI") wait on this story, not on a CLI release (see Prior spec drift).
- Evidence covers the owner's own pilot only (A01). This spec does not show that anyone else needs the Action.

## 📝 Prior spec drift

- `.ai/specs/2026-12-06-check-base-contract-change.md` is in sync with the code for what this spec uses: `check --json` carries `schemaVersion: 1`, `contractChange` when `--base` is given and `warnings[]` (`packages/cli/src/index.ts`). An unknown ref or a missing merge base exits `2` with a `git fetch` hint on stderr and no stdout (`packages/cli/src/base.ts`, `missingRefMessage`). A full 40-hex commit id is accepted as a ref (`packages/cli/src/git.ts`, `resolveRef`).
- **Corrected 2026-12-07 (PR #43):** `check --base` **is** published. `@invariantly/cli@0.0.3` (npm, 2026-12-06, tag `cli-v0.0.3`) ships it; `0.0.2` (2026-12-05) predates #15. `packages/cli/package.json` on `main` is `0.0.3`, so the Action on `main` runs a CLI that has `--base`, and #17 no longer waits on a release.

## 📝 Proposed Solution

A **composite action** at the repository root:

```yaml
# usage in an adopter's workflow
on: pull_request
permissions:
  contents: read
jobs:
  invariants:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: invariantly-dev/invariantly@v0.0.3   # or a commit SHA
        # with:
        #   file: invariants.yaml
```

The action does this:

1. **Node.** If `node` on `PATH` is 22 or newer, the action uses it. Otherwise it runs `actions/setup-node` with Node 22. A Node 24 matrix job is never downgraded.
2. **CLI.** One script, `action/run.mjs`, reads the CLI version from `packages/cli/package.json` in the Action's own directory. It installs that exact version as a separate phase using `npm install --no-save --ignore-scripts --prefix "$RUNNER_TEMP/invariantly" @invariantly/cli@<version>`. A failed install exits `2` with "could not install @invariantly/cli@X" and npm's error. It then runs the installed `invariantly check <file> --json [--base <base>]` and captures stdout, stderr and the exit code. The Action tag `vX.Y.Z` uses CLI `X.Y.Z`.
3. **Base.** On `pull_request`, use `github.event.pull_request.base.sha`. If that event has no base SHA, exit `2` and explain that the event lacks a base commit. On other supported events, run `check` without `--base` and report that contract change was not evaluated.
4. **Report.** `run.mjs` uses no dependencies. Its rendering is a pure exported function, `render()`, so tests can call it directly. It writes Markdown to `$GITHUB_STEP_SUMMARY`, echoes a short human report to the log, and exits with the CLI's code. On CLI exit `0` or `1`, require a JSON object with `schemaVersion: 1` and `ok` matching the exit status. Validate the types of the fields and entries used to render `problems`, `untested`, `unknownMarkers` and `warnings`. When `--base` was supplied, require `contractChange` with boolean `changed` and a `reasons` array matching that boolean. Require each reason to be an object with string `kind` and `path` fields and an optional string `ruleId`. Treat `contractChange.reasons[].kind` and `warnings[].code` as open enums (BACKWARD_COMPATIBILITY.md §3). Accept any string for either field and ignore unknown fields. Empty, malformed, incompatible or inconsistent reports exit `2` with "unexpected CLI output".
   - **exit 0:** ✅ "every rule has an active test", plus the contract-change section.
   - **exit 1:** ❌ the untested rules by id, with skipped counts, and unknown markers (`file:line [id]`). An invalid registry shows its problems (`path`, `message`).
   - **contract change** (when `contractChange.changed`): a section headed **"Contract change (advisory — does not fail this job)"** with one line per reason (`kind`, `path`, `ruleId`). Unknown `kind` values print as-is (open enum, `BACKWARD_COMPATIBILITY.md` §3). No change gives "No contract change since `<base>`."
   - **warnings[]** in a collapsed `<details>` block, including the code as supplied by the CLI.
   - **exit 2:** ⛔ the CLI's stderr message. When stderr starts with `base ref not found` or contains `merge base not found` (`packages/cli/src/base.ts`, `packages/cli/src/git.ts`), it adds the hint "Fetch full history: set `fetch-depth: 0` on the `actions/checkout` step." It exits `2`.
5. **Runner errors.** A missing PR base SHA, failed install, CLI launch error, or CLI termination by signal exits `2` with a diagnostic in the log and in the job summary when it is writable. If the summary path is set and appending fails, log the write error and exit `2`. When the path is unset, log the result and retain its exit status.
6. **Inputs reach shells only through `env:`**, never through `${{ }}` inside a `run:` script, which blocks script injection from branch names or inputs.

The CLI does not change. The hint, the install, the summary and Node provisioning all live in the action, so this story touches no contract path and adds no CLI flag.

**Alternatives considered**

- *`npm exec` in a shell step.* This was shorter. But `npm exec` exits `1` when the install fails, which looks the same as a coverage failure, and the shell logic could not be tested locally. Rejected in favour of a separate install phase inside a testable script.
- *A JavaScript action (`runs.using: node24`) bundling the CLI.* It needs no npm download at run time, but it commits a bundled `dist/`, duplicates the npm release as a second artifact, and lets the action's CLI drift from the npm one. Rejected; the composite action runs the same npm package that users run locally.
- *A `--format github` flag in the CLI that prints the summary itself.* That adds a CLI surface (`BACKWARD_COMPATIBILITY.md` §4) for one host. Rejected for now. The action consumes the stable `--json` contract (`schemaVersion: 1`), so an older or newer CLI keeps working with the same renderer.
- *Applying the `contract-change` label.* Rejected by the owner decision of 2026-12-06: it needs `pull-requests: write`. A follow-up may add it; CODEOWNERS is the preferred route.
- *A hosted service or GitHub App.* Non-goal N01.

## Out of scope

- `pull_request_target` is unsupported. Use `pull_request` to check PR coverage and contract changes.
- A `fail-on-contract-change` input is follow-up work. Contract changes remain advisory.

## 📝 Delta

### Capability: github-action-check

#### ADDED Requirement: Coverage gate on pull requests
The system SHALL, when its GitHub Action runs on a pull request, run `invariantly check` against the PR's base, and fail the job when `check` exits non-zero or the Action encounters a setup or reporting error.

##### Scenario: Rule without an active test
- WHEN a PR leaves INV-03 with no active test and the workflow runs the Action
- THEN the job fails and the job summary names INV-03

##### Scenario: Full coverage and no contract change
- WHEN every rule has an active test and the PR touches no contract path, registry rule or guarding test
- THEN the job passes and the summary says every rule has an active test and there is no contract change

#### ADDED Requirement: Advisory contract-change summary
The system SHALL show a contract change found by `check --base` in the job summary, with each reason, marked as advisory, and SHALL NOT fail the job or apply a label because of it.

##### Scenario: Contract path touched
- WHEN a PR changes a file matching a `contract_paths` glob and coverage is complete
- THEN the job passes and the summary shows a `contract-change` section with a `contract-path` reason for that file, marked advisory

##### Scenario: Unknown reason kind
- WHEN a CLI reports a reason kind the renderer does not know
- THEN the job summary lists the kind as-is and the Action keeps the CLI exit code

##### Scenario: Unknown warning code
- WHEN the CLI reports a structurally valid warning with an unfamiliar string code
- THEN the job summary lists the code as-is and the Action keeps the CLI exit code

#### ADDED Requirement: Missing base history
The system SHALL exit `2` when the base ref cannot be resolved or has no merge base, and SHALL suggest `fetch-depth: 0` on `actions/checkout`.

##### Scenario: Shallow checkout
- WHEN the workflow uses the default shallow `actions/checkout` (`fetch-depth: 1`) and the PR base SHA or merge base is missing from the checkout
- THEN the Action exits `2`, failing the job, and the log and job summary show the CLI's message and tell the maintainer to set `fetch-depth: 0` on `actions/checkout`.

#### ADDED Requirement: No AI and no credentials
The system SHALL need only `contents: read`, read no secret or token, install no agent CLI, and make no AI call.

##### Scenario: Static audit of the definition
- WHEN `action.yml` and `action/run.mjs` are inspected
- THEN they reference no `secrets.*`, `github.token` or `GITHUB_TOKEN`, install no agent CLI, and the script imports only `node:fs`, `node:path`, `node:process`, `node:os` and `node:child_process` (no network or AI module)

#### ADDED Requirement: Pinned CLI version
The system SHALL run the exact `@invariantly/cli` version declared in the package manifest shipped with the Action.

##### Scenario: Version pinned by the Action release
- WHEN the workflow uses Action tag `v0.0.3`
- THEN the job runs `@invariantly/cli@0.0.3`, and the summary footer names that version

## 📝 Architecture

```mermaid
flowchart LR
  W[adopter workflow<br/>existing] --> C[actions/checkout fetch-depth 0<br/>existing]
  C --> A[action.yml composite<br/>new]
  A --> N[setup-node only if node &lt; 22<br/>existing action]
  A --> R[action/run.mjs<br/>new: validate, install, run, render]
  R --> X["npm install @invariantly/cli@version<br/>then check --json --base<br/>existing CLI, unchanged"]
  R --> S[$GITHUB_STEP_SUMMARY + log + exit code]
```

Only the action wrapper and the renderer are new; the checker is the released CLI, unchanged.

- **New files:** `action.yml` at the root (input `file`; no outputs), `action/run.mjs`, and tests in `packages/cli/test/action.test.ts`. That test file calls `render()` with recorded `--json` fixtures, runs `run.mjs` end to end with a fake `npm` on `PATH` that "installs" the built `dist/`, and statically audits `action.yml`.
- **Docs:** README gets a "Run it in GitHub Actions" section with the workflow above. `BACKWARD_COMPATIBILITY.md` gets a new surface, "7. GitHub Action": the input, the job-result mapping, and the advisory rule. `SECURITY.md` gets a line in the threat model: no token, no secret, a package download from npm only.
- **Consumers:** #17 (this repository's CI, via `uses: ./`) and Pilot A. Neither changes in this story.
- **Release coupling:** the Action is referenced by a tag `vX.Y.Z` of this repository, and that tag's `action.yml` defaults to CLI `X.Y.Z`. The script reads `packages/cli/package.json` from its own Action checkout, so a package version bump also updates the Action's pin. That version is `0.0.3`, which has `--base`, so `uses: ./` on `main` works today and #17 does not wait for a release. Tag policy (owner, 2026-12-07): Action releases are tagged `vX.Y.Z`, matching the pinned CLI version; `cli-vX.Y.Z` tags stay for npm publishes; no moving major tag (such as `v0`) before 1.0; README recommends pinning by commit SHA.
- No CLI source, schema, registry or contract path changes. No runtime dependency is added.

## 📝 API Contracts

`action.yml` input. This is a new public surface, recorded in `BACKWARD_COMPATIBILITY.md` §7.

| Input | Default | Meaning |
|---|---|---|
| `file` | `invariants.yaml` | registry path, relative to the workspace |

Job result: CLI exit `0` passes; `1` and `2` fail. A contract change never changes the result. Required permissions: `contents: read`. The renderer reads `--json` `schemaVersion` 1 and ignores unknown fields.

## 📝 Edge Cases & Failure Scenarios

- **Shallow checkout or base not fetched:** exit `2` with the CLI message plus the `fetch-depth: 0` hint, and no coverage report (the CLI compares first).
- **Fork PRs:** they run with a read-only token and no secrets. The action needs neither, so it works the same.
- **`pull_request_target`:** unsupported. Document this in README because its default checkout is the base branch.
- **`push` or `workflow_dispatch` events:** coverage only; the summary says "contract change not evaluated".
- **npm registry unavailable, or the pinned version does not exist:** the install phase fails, and the action exits `2` with npm's error and "could not install @invariantly/cli@X". Infrastructure failures are never reported as coverage failures.
- **CLI older than the `--base` release:** it rejects the flag with a usage error, and the action exits `2` with the CLI's own message. The release smoke test verifies the CLI shipped with the tag.
- **Exit `2` for another reason** (registry file missing, unsupported repository): the CLI message only, without the fetch hint.
- **Invalid CLI report** (empty or malformed JSON, unsupported schema version, missing or malformed report fields, or disagreement with the CLI status): exit `2`, "unexpected CLI output". The renderer never guesses success.
- **No `GITHUB_STEP_SUMMARY`** (run locally or with another runner): the log output is still written, and the summary is skipped.
- **Registry in a subdirectory:** `file: path/to/invariants.yaml`. The CLI resolves tests and the repository from the registry's directory.

## 📝 Risks & Impact Review

- **Release gate (corrected 2026-12-07):** `@invariantly/cli@0.0.3` already ships `--base`, so the Action is usable today by commit SHA. Only the first `vX.Y.Z` Action tag remains, which the owner pushes; no version bump is needed for it.
- **New public surface:** the registry input and the "advisory never fails" rule become a contract. Renaming the input later is breaking for every workflow that sets it. Defaults can change compatibly.
- **Supply chain:** the job downloads the pinned npm package at run time, with install scripts disabled. README recommends pinning the action by commit SHA. The action has no write permission and no token, which bounds the damage to the job result (risk-medium, as labelled on #16).
- **Direction calls (not defects):** composite rather than JavaScript action; root `action.yml` rather than a separate repository; no Marketplace listing. Each is reversible and listed under Resolved assumptions.
- **Not a contract-path change:** this story touches none of the `contract_paths` in `invariants.yaml`.

## 📝 Decisions in play

- **D13:** the GitHub Action is a deterministic checker without AI. Implemented as specified.
- **D15 step 1:** `check`, marker collection and the Action. This is the last piece of step 1.
- **N01:** not a hosted service or GitHub App. Respected.
- **R02:** never handles credentials; installs no agent CLI. Respected by the static audit test.
- **R03:** no AI in CI. Respected and guarded by INV-10 (see A7).
- **Owner decision on #16 (2026-12-06):** contract change advisory, no label, `contents: read`, exit `2` with a `fetch-depth: 0` hint. Implemented as specified. The follow-ups (CODEOWNERS, `--fail-on-contract-change`) stay out.

No decision is superseded.

## Resolved assumptions (autonomous defaults)

| # | Question | Applied default | Why |
|---|---|---|---|
| A1 | Where does the Action live, and is it listed on the Marketplace? | `action.yml` at this repository's root, referenced as `invariantly-dev/invariantly@vX.Y.Z`; **not** listed on the Marketplace | One repository and one release flow; tag and CLI version move together. GitHub's Marketplace requirements exclude repositories that contain workflow files, so a listing would mean a separate repository. Publishing waits for the owner, as #16 says. Reversible. |
| A2 | Composite action running the npm package, or a JavaScript action bundling the CLI? | Composite; `action/run.mjs` installs `@invariantly/cli@<version>` from npm and runs it | No committed bundle, no second artifact, and the same binary users run locally. Reversible. |
| A3 | How does the action get Node ≥ 22? | It uses `node` on `PATH` when it is ≥ 22, otherwise `actions/setup-node` with 22 | One `uses:` step, as the acceptance criteria ask, without downgrading a Node 24 job. Reversible. |
| A4 | Which commit is used as the base? | `github.event.pull_request.base.sha` on `pull_request`; coverage only on other events | A commit id needs no branch-name resolution and is exact for the event. Reversible. |
| A5 | Where does the `fetch-depth: 0` hint come from? | The action adds it on exit `2` when the CLI reports a missing base ref or merge base; the CLI message stays as it is | It keeps a GitHub-specific hint out of a host-neutral CLI, and no CLI change is needed. Reversible. |
| A6 | How is the CLI version selected? | Read the package manifest from the Action checkout. The tag is the only public version selector. | Each release uses the CLI it was verified against. |
| A7 | Add a registry rule (an `INV-NN`) for "the Action makes no AI call and reads no secret"? | **Owner decision 2026-12-07 (PR #43):** add INV-10 (`check: integration`), approved on PR #43 with the wording: "The GitHub Action makes no AI call, reads no secret, and fails the job only when `check` fails (invalid registry, a rule without an active test, or an unknown marker: exit 1) or on a setup error (exit 2), never because of a contract change." `action.yml` and `action/**` join `contract_paths`; the guarding tests carry `[INV-10]`. | Approved by the owner; the PR carries `contract-change`. |
| A8 | Should the action expose outputs (e.g. `contract-change`) for later labelling workflows? | No outputs in this story | Least new surface; outputs can be added compatibly with the CODEOWNERS or label follow-up. Reversible. |

## 📋 Phasing

- **Phase 1:** `action/run.mjs`, with the renderer, the job-result mapping and the install/run phases, tested against recorded `--json` fixtures and a fake `npm`. Shippable alone and inert until `action.yml` uses it.
- **Phase 2:** `action.yml` (Node detection, inputs through `env:`, a call to `run.mjs`) and the static audit tests, plus README, `BACKWARD_COMPATIBILITY.md` §7 and `SECURITY.md`.
- **Phase 3 (owner, outside this PR):** the first `vX.Y.Z` Action tag (the CLI with `--base` is already published as `0.0.3`). Before announcing availability, #17 dogfoods the Action in this repository's CI (pass case), and a public sandbox repository exercises the fail and shallow-checkout cases (QA plan on PR #43).

## 📋 Implementation Plan

**Phase 1: Run script and renderer**

1. Record schema version 1 fixtures from the built CLI for a pass with no change, an untested rule, an unknown marker, an invalid registry, each supported contract reason kind, and warnings. Derive fixtures with an unknown reason kind and an unknown warning code by changing those strings in recorded reports. Capture exit `2` stderr and status separately, with empty stdout.
2. Add the pure `render({ stdout, stderr, exit, base, version })` in `action/run.mjs` (Node built-ins only), returning `{ summary, log, exit }`. Tests in `packages/cli/test/action.test.ts` call it on each fixture and assert: the exit code, the rule ids named, the "advisory" heading, the unknown reason kind and warning code displayed as-is with unchanged exit status, the `fetch-depth: 0` hint only for a missing base ref or merge base, and "unexpected CLI output" plus exit `2` for malformed JSON, parseable JSON with invalid fields, an unsupported schema version, an inconsistent `ok`, missing `contractChange` when `--base` was supplied, or a malformed reason entry such as `reasons: [null]`.
3. Add `run.mjs`'s main: read the inputs from env (`INV_FILE`, `INV_BASE`, `GITHUB_EVENT_NAME`, `RUNNER_TEMP`, `GITHUB_STEP_SUMMARY`), read the Action’s package version, install, run and render. Tests run it with a fake `npm` first on `PATH` that records its arguments and links the built `dist/` as the installed CLI. They assert that the Action checkout’s exact package version is passed to npm with `--ignore-scripts` even when the caller workspace has its own package manifest; that a failing fake install exits `2` with "could not install"; that an unknown base commit in a temporary git repository exits `2` with the hint; that a pull request event without a base SHA exits `2`; that a push event runs coverage only; and that a run with no `GITHUB_STEP_SUMMARY` still logs. Exercise CLI launch failure, signal termination, and summary append failure. Assert exit `2` and a diagnostic in the log for each failure. Check the summary diagnostic whenever the summary is writable, including for a failing install or missing PR base SHA.

**Phase 2: Action definition and docs**

4. Add `action.yml`: input `file`; a Node detection step and a conditional `actions/setup-node`; then `node "$GITHUB_ACTION_PATH/action/run.mjs"`. Every input is passed through `env:`. Tests parse `action.yml` with `yaml` and assert: no `secrets.`, `github.token` or `GITHUB_TOKEN`; no `${{ inputs.* }}` or `${{ github.event.* }}` inside a `run:`; no agent CLI (`claude`, `codex`, `gemini`, `@anthropic-ai`, `openai`) anywhere; the only public input is `file`; the workflow passes the event name and PR base SHA through `env:`; and `run.mjs` imports only `node:fs`, `node:path`, `node:process`, `node:os`, `node:child_process`.
5. README: add a "Run it in GitHub Actions" section with the workflow, `fetch-depth: 0`, `permissions: contents: read`, advisory contract change, SHA pinning, the explicit exclusion of `pull_request_target`, and the note that the Action needs a CLI release with `--base`. Add §7 to `BACKWARD_COMPATIBILITY.md` and a threat-model line to `SECURITY.md`. Check: `pnpm test`, `pnpm run validate`, `pnpm run check`.

**Phase 3 (owner; listed so it is not lost)**

6. ~~Bump and publish the CLI with `--base`~~ (done: `0.0.3`). Push the first Action tag `vX.Y.Z` matching the pinned CLI version (owner; never by automation).
7. Before announcing availability, run the README workflow on GitHub with the released Action tag and its default CLI version. Verify a passing pull request with an advisory contract change and a failing pull request with a named uncovered rule. In a separate run, omit `fetch-depth: 0` on an ordinary PR whose base SHA or merge base is missing from the default shallow checkout. Verify exit `2` and that the job summary says to set `fetch-depth: 0` on `actions/checkout`. Record the workflow run links with the release evidence. This smoke test is required for announcing availability and may occur after the implementation PR merges.
8. #17: `uses: ./` in `.github/workflows/ci.yml`, which exercises the Action end to end on GitHub.

**Archive**

9. On the implementation PR, archive the Delta into `.ai/specs/capabilities/github-action-check.md`.
