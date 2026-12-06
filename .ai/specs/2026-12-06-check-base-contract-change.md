# `invariantly check --base` reports a contract change and its reasons

Extends: .ai/specs/2026-12-06-check-pytest-markers.md

Source: issue #15 (E02-S03, epic #12, depends on #13, closed). Design authority: `.ai/specs/product-brief.md` (D09, D13, D15 step 1, R01, R03), the owner decisions OD-01 to OD-07 recorded in `.ai/prototypes/discovery/pr-check-contract-change/revision-003/README.md`, the `--json` contract approved on #15 on 2026-12-06, `docs/format.md` and `BACKWARD_COMPATIBILITY.md`.

## 📝 TLDR

A maintainer who reviews a pull request written by an agent cannot tell today, without reading the whole diff, whether it touched a promise: the registry, a contract path, a guarding test or its skip state. Proposed: `invariantly check --base <git ref>` also compares the current commit with that ref and reports whether the change is a `contract-change`, with one reason per finding. The result is advisory: exit codes stay driven by coverage (OD-01). The same change gives `check --json` a `schemaVersion`, a `contractChange` object and a structured `warnings` array, and adds `schemaVersion` to `validate --json`, as approved on #15.

## 📝 Problem Statement

- The brief's user outcome is that "a change to a promise in a pull request always reaches a human". `contract_paths` exists in the format (`docs/format.md`), but nothing reads it: no command reports that a PR touched a contract path, edited a rule or skipped a guarding test.
- The GitHub Action (#16) and invariantly's own CI (#17) depend on this report; both wait on this story.
- Evidence covers the owner's own pilot only. This spec does not show that anyone else needs the feature (A01, A01′).

## 📝 Proposed Solution

`check` gains one option, `--base <ref>`. With it, after the existing coverage check, `check` computes the **merge base** of `<ref>` and `HEAD` and compares the two commits:

1. **Contract paths.** Every file changed between the merge base and `HEAD` that matches a `contract_paths` glob gives a `contract-path` reason.
2. **Registry.** If the registry file changed, rules added, removed, or with a changed `statement` or `status` each give a `registry` reason naming the rule.
3. **Guarding tests.** For changed test files, the markers and their active state are read on both sides with the existing scanners. A rule that lost markers gives `marker-removed`; a rule that lost active tests beyond that gives `skip-added`.

The comparison reads **git objects directly from `.git` with a small read-only reader** (refs, loose objects, pack files). It starts no process, runs no git configuration (external diff drivers, textconv, fsmonitor, hooks) and cannot trigger a network fetch. That keeps INV-05 and INV-06 true by construction and their guard tests intact.

**Alternatives considered**

- *Spawn the `git` binary.* It is the obvious and complete implementation. But `check` would import `node:child_process`, which the `[INV-06]` guard test forbids by name ("imports no network, process or AI module"). Repository git configuration can also run commands (`diff.external`, textconv, `core.fsmonitor`), and a partial clone fetches missing objects over the network on Git older than 2.44 (the CI image here has 2.43). Hardening is possible, but it needs owner approval to relax an `[INV-06]` test and leaves a residual risk. Rejected; the owner confirmed the in-house reader on 2026-12-06 (Q1).
- *Add `isomorphic-git` as a dependency.* It is a runtime dependency (ask first under AGENTS.md), much larger than the subset needed, and pulls in modules outside the INV-06 allowlist. Rejected.
- *Compare the working tree instead of `HEAD`.* That catches uncommitted edits locally, but it has to read the index and untracked files, and it differs from what the pull request shows. Rejected; `--base` compares commits only, and the docs say so.

## 📝 Delta

### Capability: check-contract-change

#### ADDED Requirement: Contract-change report against a base ref
The system SHALL, when `check` runs with `--base <ref>`, compare the merge base of `<ref>` and `HEAD` with `HEAD` and report whether the change is a contract change, with one reason per finding, without changing the exit code.

##### Scenario: Contract path changed
- WHEN a branch changes a file that matches a `contract_paths` glob and `check --base main` runs
- THEN the report marks a contract change and lists a `contract-path` reason with that file; the human report also names the glob it matched

##### Scenario: Rule statement edited
- WHEN a branch edits one rule's `statement` (or `status`) in the registry
- THEN the report lists a `registry` reason with the registry path and that rule's id

##### Scenario: Rule added or removed
- WHEN a branch adds or removes a rule
- THEN the report lists a `registry` reason with that rule's id

##### Scenario: Guarding test skipped
- WHEN a branch adds `.skip` to a `[INV-03]` vitest test, or `@pytest.mark.skip` to an `invariant("INV-03")` test
- THEN the report lists a `skip-added` reason for INV-03 with the test file

##### Scenario: Guarding test removed or renamed away
- WHEN a branch deletes a test carrying `[INV-02]`, or renames it so it no longer carries the marker
- THEN the report lists a `marker-removed` reason for INV-02 with the file; if that was INV-02's only active test, coverage also fails as today

##### Scenario: Test moved between files
- WHEN a branch moves a guarding test from one file to another and keeps its marker and active state
- THEN no `marker-removed` or `skip-added` reason is reported for that rule

##### Scenario: No contract change
- WHEN a branch changes only code outside contract paths and no guarding test
- THEN the report says there is no contract change, and `contractChange` is `{ "changed": false, "reasons": [] }` in `--json`

##### Scenario: Advisory only
- WHEN a contract change is found and every rule has an active test
- THEN `check` exits `0`

##### Scenario: Invalid registry
- WHEN the registry at `HEAD` is invalid
- THEN `check --base` still lists `contract-path` reasons (using the globs of every registry side that parses as YAML), compares no rules or markers, and exits `1` for the invalid registry

##### Scenario: Unknown base ref
- WHEN `--base` names a ref that does not resolve to a commit, or the merge base is missing (for example in a shallow clone)
- THEN `check` exits `2` with a message naming the ref and suggesting a `git fetch`, and prints no report

##### Scenario: Read-only
- WHEN `check --base` runs on any repository
- THEN no file, ref or index entry changes, `check` starts no process, and no network or AI call is made

### Capability: check-report

#### ADDED Requirement: Versioned JSON report
The system SHALL include `"schemaVersion": 1` in every `check --json` and `validate --json` document, and keep every existing field unchanged.

##### Scenario: validate --json
- WHEN `validate --json` runs on any registry
- THEN the document has `schemaVersion: 1` and the existing `file`, `ok`, `ruleCount` and `problems`

##### Scenario: Open enums
- WHEN a consumer reads `contractChange.reasons[].kind` or `warnings[].code`
- THEN the documented contract says that unknown values must be ignored; a new kind or code is a compatible change within `schemaVersion` 1, and removing or renaming one needs a `schemaVersion` bump

#### MODIFIED Requirement: Diagnostics on stderr
The system SHALL report `check` diagnostics that do not change the result (lexical faults, pytest configuration problems, ignored pytest options, `skipif` coverage) as `warnings[]` entries `{ code, message, path, line? }` in `--json` mode, with nothing written to stderr for them, and as `⚠ …` lines on stderr in human mode. A warning never changes `ok` or the exit code.

##### Scenario: skipif in JSON mode
- WHEN `check --json` scans an otherwise active pytest test with `skipif`
- THEN `warnings` holds one `skipif-runtime-condition` entry with the file and the `def` line, stdout holds exactly one JSON document, and the warning is not on stderr

##### Scenario: No warnings
- WHEN `check --json` runs and nothing produces a diagnostic
- THEN `warnings` is `[]`, with or without `--base`

##### Scenario: Human mode
- WHEN `check` runs without `--json`
- THEN each warning is a `⚠ …` line on stderr, as today

Frozen by: `packages/cli/test/cli.test.ts` (characterization step 1.1: today `check --json` writes the `skipif` warning to stderr and one JSON document to stdout)

## 📝 Architecture

```mermaid
flowchart LR
  CLI["index.ts — parses --base (changed)"] --> CF["checkFile (existing; returns warnings, takes base)"]
  CF --> COV["coverage: untested / unknownMarkers / links (existing)"]
  CF --> CC["contractChange (new, base.ts)"]
  CC --> GR["git object reader (new, git.ts, read-only)"]
  CC --> SC["findTests / scanPytest (existing scanners, reused)"]
  CC --> VT["validateText (existing, for the base registry)"]
```

`--base` adds one read-only branch beside the coverage check. It reuses the existing scanners and validator, and only the new git reader touches `.git`.

- **`packages/cli/src/git.ts` (new).** A minimal read-only object store for SHA-1 repositories:
  - **Locating:** finds the repository from the registry's directory upwards. It follows a `.git` file (`gitdir:`) and `commondir` for linked worktrees, and reads `objects/info/alternates`.
  - **Refs:** reads loose refs and `packed-refs`. It resolves `<ref>` in git's documented order (`<ref>`, `refs/<ref>`, `refs/tags/<ref>`, `refs/heads/<ref>`, `refs/remotes/<ref>`, `refs/remotes/<ref>/HEAD`), plus a full 40-hex commit id.
  - **Objects:** reads loose objects (`node:zlib` inflate) and pack files through their v2 `.idx`, including `OFS_DELTA` and `REF_DELTA`.
  - **Commits, trees and blobs:** parses commit parents and trees, and reads blobs by path.
  - **Merge base:** a breadth-first search over parents. It honours `.git/shallow`; a missing parent means "merge base not found".
  - **Tree diff:** recursive tree diff by entry id, without rename detection.
  - **Unsupported repositories:** a reftable repository (`extensions.refStorage`), a SHA-256 repository (`extensions.objectFormat`) or an object it cannot find is a usage or file error (exit 2) with a message naming the reason. A missing object is never fetched.
  - **Imports:** `node:fs/promises`, `node:path` and `node:zlib` only.
- **`packages/cli/src/base.ts` (new).** Computes `contractChange` from the two trees: the path diff, the `contract_paths` matcher, the registry comparison and the marker comparison. It imports `git.ts`, `validate.ts` and the scanners exported from `check.ts`.
- **`check.ts` (changed).** It exports what `base.ts` needs: `scanPytest`, the test-path predicate and the pytest configuration reader. `checkFile` returns `warnings: Warning[]` in place of calling `options.warn`, and accepts `options.base`. The `warn` callback option is kept and still receives each message, so library callers see no change.
- **`index.ts` (changed).** It adds `--base <ref>` (accepted only with `check`; with `validate` it is a usage error, exit 2) and adds `schemaVersion: 1` when it serializes either command's JSON. In human mode it prints warnings to stderr. In JSON mode it prints none. The human `--base` lines and the exact message for refs other than `main` are decided in the implementing PR (owner decision on #15; prototype PA-01 and PA-11).
- **`contract_paths` matching.** Globs are relative to the registry's directory, with `/` separators. `*` and `?` match within one path segment, and `**` matches any number of segments, as in the shipped `schema/**`. A pattern without a glob character matches that exact path. The matcher is in-house (no new dependency). Patterns come from the **union** of the base and `HEAD` registries, so a PR that removes a contract path entry is still checked against it. A registry that does not parse as YAML contributes no patterns.
- **Registry comparison.** This runs only when the `HEAD` registry is valid (OD-03). The base registry is read from the merge base at the same path.
  - **Rule changes:** each rule id added, removed, or with a changed `statement` or `status` gives one `registry` reason with `ruleId`.
  - **Whole-registry reasons:** a change to the `contract_paths` list, a base registry that is missing or invalid, or a registry that is not valid YAML at the merge base each give one `registry` reason without `ruleId`.
  - **Not reasons:** changes to `source`, `rationale`, `check` or `components` give no reason of their own. The registry file is a contract path in every registry that lists it, as this repository does.
- **Marker comparison.** This runs only when the `HEAD` registry is valid.
  - **Which files:** the changed paths, on either side, that the current test-file rules select (`*.test.*` / `*.spec.*`, the pytest patterns and the pytest configuration at `HEAD`).
  - **Counting:** both sides are scanned with the existing scanners. For each rule id, the scan sums markers (M) and active markers (A) over those files.
  - **`marker-removed`:** M fell. One reason per file whose own count fell.
  - **`skip-added`:** A fell by more than M. One reason per file whose own active count fell beyond its marker drop.
  - **Moves:** summing over all changed files first means a test moved between files gives no reason.
  - **Unscannable files:** a file with a lexical fault on either side contributes nothing to the comparison.
- **Reasons** are de-duplicated and sorted by kind (`contract-path`, `registry`, `marker-removed`, `skip-added`), then path, then rule id. `path` is relative to the repository root with `/` separators.
- **Read-only, no network, no processes.** `git.ts` opens files for reading only and never writes objects, refs, the index or `FETCH_HEAD`. The `[INV-06]` import test gains `git.ts` and `base.ts` in its file list and `node:zlib` in its allowlist. That widens the files it guards and permits no process or network module. The implementing PR proposes adding both files to `contract_paths` and to the `components` of INV-05 and INV-06 (registry edits need owner approval on that PR).

## 📝 API Contracts

`invariantly check [file] [--json] [--base <ref>]`. `--base` is new. Without it, nothing changes except the additive `schemaVersion` and `warnings` fields in JSON.

`check --base main --json`, as approved on #15:

```json
{
  "schemaVersion": 1,
  "file": "invariants.yaml",
  "ok": true,
  "ruleCount": 1,
  "problems": [],
  "testFileCount": 1,
  "untested": [],
  "unknownMarkers": [],
  "links": [{ "id": "INV-01", "file": "tests/test_lifecycle.py", "line": 12, "test": "test_order_lifecycle", "active": true }],
  "contractChange": {
    "changed": true,
    "reasons": [
      { "kind": "contract-path", "path": "orders/lifecycle.ts" },
      { "kind": "registry", "path": "invariants.yaml", "ruleId": "INV-01" }
    ]
  },
  "warnings": [
    { "code": "skipif-runtime-condition", "message": "coverage depends on a runtime condition", "path": "tests/test_lifecycle.py", "line": 12 }
  ]
}
```

- **`schemaVersion`:** the number `1`, in `check --json` and `validate --json`.
- **`contractChange`:** present only with `--base`. `changed` is `true` exactly when `reasons` is non-empty.
  - **`reasons[]`:** each entry is `{ kind, path, ruleId? }`.
  - **`kind`:** an open enum. Today it is `contract-path`, `registry`, `marker-removed` or `skip-added`.
  - **`ruleId`:** present only when the reason concerns one rule.
- **`warnings[]`:** always present on `check --json`.
  - **Entries:** `{ code, message, path, line? }`. `line` is one-based and present only for a known source location.
  - **Lexical faults:** carry the fault line, with the column in `message`.
  - **`code`:** an open enum. This change emits `skipif-runtime-condition`, `lexical-fault`, `pytest-config-invalid` and `pytest-option-ignored`. The approved `file-unreadable` is reserved but not emitted: an unreadable test file stays a file error, exit 2, as today.
- **Open enums:** consumers must ignore unknown `kind` and `code` values. Adding one is compatible within `schemaVersion` 1. Removing or renaming one requires a `schemaVersion` bump.
- **Exit codes:** unchanged (INV-04, INV-08). A contract change never changes the exit code (OD-01). An unknown base ref, a missing merge base, no git repository or an unsupported repository is exit `2`. A ref that starts with `-` is rejected as a usage error before any lookup.
- **Not a contract:** the wording of `message` and of all human output.
- **Documents updated in the implementing PR:** README (usage, exit codes, JSON), `--help`, `docs/format.md` (what `contract_paths` triggers; "Linking tests to rules" usage line) and `BACKWARD_COMPATIBILITY.md` §3 and §4 (new fields, open-enum rule, new flag).

## 📝 Edge Cases & Failure Scenarios

| Case | Behaviour |
|---|---|
| GitHub Actions default checkout (`fetch-depth: 1`) | Base ref or merge base not found → exit 2, "base ref not found …; fetch it first". The Action's summary adds the `fetch-depth: 0` hint (OD-04, OD-07; #16). |
| `--base HEAD` or a ref equal to `HEAD` | Empty diff → `changed: false`. |
| `HEAD` is unborn (no commit yet) | Exit 2: nothing to compare. |
| Uncommitted edits | Not compared. Coverage still reads the working tree. The docs say that `--base` compares commits. |
| Registry outside the repository root | `contract_paths` globs and the registry path are relative to the registry's directory. Reason paths are relative to the repository root. |
| Registry renamed or moved | It is read from the same path at the merge base. If it is absent there, one `registry` reason without `ruleId` is reported. |
| Test file renamed with unchanged content | Both paths are changed. Sums are equal, so there is no marker reason. |
| Rule id removed from the registry together with its tests | `registry` reason for the rule. `marker-removed` reasons for its files as well. |
| Lexical fault introduced at `HEAD` in a guarding file | The file contributes nothing at `HEAD`. A `lexical-fault` warning is shown. Coverage may fail as today. No marker reason is invented from the fault. |
| Pack index v1, multi-pack-index only, reftable, SHA-256 | Unsupported → exit 2 naming the reason. Pack index v2 is the format Git has written by default since 1.5.2. |
| Merge-base search over a very long history | A breadth-first search over commits. Pack index lookups are binary searches. No limit is applied in 0.1. |
| Symlinked contract path | Matched by path like any other tree entry. Its target is not followed. |

## 📝 Risks & Impact Review

- **Public contract.** `schemaVersion`, `contractChange`, `warnings` and `--base` are additive under `BACKWARD_COMPATIBILITY.md` §3 and §4. The owner approved them on #15 on 2026-12-06, including the open-enum rule. The implementing PR is a `contract-change` and needs a human merge.
- **Behaviour change.** In `--json` mode, warnings move from stderr to `warnings[]`. A script that reads stderr in JSON mode loses them. This is part of the approved contract, and the 0.0.x release notes state it.
- **A home-grown git reader.** It can be wrong where Git is complex: deltas, alternates, shallow history. A wrong read could hide a contract change. Mitigations:
  - the reader fails closed (exit 2) on anything it does not understand;
  - Phase 2 tests every format against fixtures created with the real `git` in the test setup;
  - a test asserts that its diff equals `git diff --name-only` on randomized fixture repositories.
  
  Tests may spawn `git`; `check` itself never does.
- **Advisory result.** The gate is a person reading the report plus the label added in #16 or #17. `check` alone does not block a merge (OD-01).
- **Rollback.** Removing `--base` later would be a breaking change of a flag. Until 0.1 ships, the 0.0.x path in `BACKWARD_COMPATIBILITY.md` allows it with release notes.

## 📝 Decisions in play

- D13 (deterministic checker in CI, no AI), R01 (the tool never changes the registry), R03 (no AI in CI), D15 step 1.
- OD-01 (advisory), OD-02 (an unknown marker is not a reason), OD-03 (path-based only with an invalid registry), OD-05 (reason shape and kinds), OD-06 (`schemaVersion` 1, also in `validate --json`), OD-07 (local missing-ref message).
- Owner addition of 2026-12-06: `reasons[].kind` and `warnings[].code` are open enums.
- INV-04, INV-05, INV-06, INV-07 and INV-08 stay green and unchanged in statement. INV-09 is proposed (status `proposed`) in the implementing PR, for the owner to approve there: "`invariantly check --base` reports a contract change for every changed contract path, every added, removed or re-worded rule, and every guarding test removed or newly skipped since the merge base, and never changes the exit code because of it."
- Nothing here supersedes a brief decision.

## Resolved assumptions (autonomous defaults)

| # | Question | Applied default | Why | Confirm? |
|---|---|---|---|---|
| Q1 | How does `check` read git history: spawn `git`, or read `.git` itself? | A read-only in-house object reader (`git.ts`, `node:zlib` only). It fails closed on unsupported formats. | Spawning `git` needs `node:child_process`, which the `[INV-06]` guard test forbids. Relaxing that test needs owner approval, and git configuration can run commands or fetch. The in-house reader keeps every guard test intact and needs no dependency, at the cost of about 500 lines and format limits. | confirmed by the owner, 2026-12-06 |
| Q2 | Which range is compared? | Merge base of `<ref>` and `HEAD` → `HEAD`, committed only. | This matches what a pull request shows, and it never reads the index or untracked files. | reversible |
| Q3 | Which `contract_paths` apply when the list itself changes? | The union of base and `HEAD`. A change to the list is a `registry` reason without `ruleId`. | An agent cannot hide a change by removing its glob in the same PR. | reversible |
| Q4 | How are marker changes counted when tests move between files? | Totals per rule over all changed test files, using `HEAD`'s discovery rules for both sides. Reasons go to the files whose counts fell. | Moves and renames do not raise false reasons. Removing the only test still raises `marker-removed` and fails coverage (PA-07). | reversible |
| Q5 | Which registry edits are `registry` reasons? | A rule added or removed, `statement` or `status` changed, the `contract_paths` list changed, or the base registry missing or invalid. | This follows the issue's scope. Other field edits are covered by the registry's own contract path. | reversible |
| Q6 | Does the JSON reason carry the matched glob? | No. Only the human output names the glob, which meets the issue's acceptance criterion. | The owner approved `{ kind, path, ruleId? }`. Adding an optional field later is compatible. | reversible |
| Q7 | Which warning codes ship? | `skipif-runtime-condition`, `lexical-fault`, `pytest-config-invalid`, `pytest-option-ignored`. `file-unreadable` is reserved but not emitted. | These map the four existing warning sites one to one. An unreadable test file stays exit 2, so no exit code changes. | reversible |
| Q8 | `--base` with `validate`? | Usage error, exit 2. | `validate` has no test or history scope. A later addition stays compatible. | reversible |
| Q9 | Where does the new code live, and does it become a contract path? | `git.ts` and `base.ts`. The implementing PR proposes them for `contract_paths` and for INV-05 and INV-06 `components`, plus a new INV-09 (status `proposed`). | `check.ts` is already about 1,200 lines. Registry edits need owner approval on that `contract-change` PR. | reversible |
| Q10 | Should the versioned JSON and structured warnings (`check-report`) be split from `--base` (`check-contract-change`) into separate specs? | One spec, two deliverables. Phase 1 may ship as its own PR. | The owner approved both as one `--json` contract on #15. They share the report shape, and splitting the spec adds no decision. | reversible |

## 📋 Phasing

1. **Versioned JSON with structured warnings**: `schemaVersion` on both commands and `warnings[]` on `check`. This ships on its own, with no `--base`.
2. **Git object reader**: `git.ts` with fixture tests. No CLI change yet.
3. **`--base` and contract-change reasons**: the flag, the four reason kinds, exit 2 cases and docs.

Phase 1 is independently shippable and may land as its own `contract-change` PR first. Phases 2 and 3 ship together, because the reader has no user without `--base`. Every implementing PR carries `contract-change` (owner, 2026-12-06).

## 📋 Implementation Plan

### Phase 1 — Versioned JSON and structured warnings

1. **Characterize:** add a CLI test pinning today's behaviour. `check --json` on a fixture with a `skipif` test writes the warning to stderr and exactly one JSON document to stdout. Run it green on unchanged code and commit it alone.
2. Add a `Warning` type, and have `checkFile` collect `warnings` at the four existing sites. Keep the `warn` callback. Unit tests cover each code, `line` presence and the lexical-fault column in `message`.
3. `index.ts`: emit `schemaVersion: 1` for `check --json` and `validate --json`, and emit `warnings`. In JSON mode print no warning to stderr. In human mode keep the `⚠` lines. Update the step-1 test to the new scenarios, and keep `[INV-04]` and `[INV-08]` tests green.

### Phase 2 — Read-only git object reader

1. **`git.ts` basics:** repository discovery (`.git` dir and file, `commondir`), loose refs, `packed-refs`, ref resolution order and loose objects. The tests build fixture repositories with the real `git` in a temporary directory.
2. **Pack files:** v2 `.idx` lookup, `OFS_DELTA` and `REF_DELTA`, and alternates. Tests run `git gc` and `git repack -adf --depth=50` on the fixtures.
3. **History and diffs:** merge base with `.git/shallow` handling, and a recursive tree diff. A test compares the result with `git merge-base` and `git diff --name-only` over randomized fixture histories.
4. **Failing closed:** reftable, SHA-256 and missing objects exit 2, with a test for each. An `[INV-05]` test asserts that the `.git` directory, every file under it and the working tree are byte-identical before and after a run. Add `git.ts` to the `[INV-06]` import test with `node:zlib` allowed.

### Phase 3 — `--base` and the contract-change report

1. **The flag:** `index.ts` parses `--base`. With `validate`, or with a value that starts with `-`, it exits 2. A missing ref or merge base exits 2 with a message naming the ref. `[INV-08]` tests cover these exit codes.
2. **`contract-path` reasons:** `base.ts` adds the glob matcher (unit tests for `*`, `?`, `**`, exact paths) and the union of base and `HEAD` patterns.
3. **`registry` reasons:** rule added, removed, `statement`, `status`, the `contract_paths` list, a missing or invalid base registry, and the invalid-`HEAD` rule (OD-03).
4. **Marker reasons:** `marker-removed` and `skip-added` for vitest and pytest. Tests cover the move-between-files case, PA-07 (removing the only test also fails coverage) and a lexical fault at `HEAD`.
5. **Output:** human output for `--base`, with the wording decided in this PR, the matched glob named, and reasons in a stable order. Tests cover the "no contract change" output and `changed: false` in JSON.
6. **Docs and registry proposals:** update README, `--help`, `docs/format.md` and `BACKWARD_COMPATIBILITY.md` §3 and §4 (including the open-enum rule). Propose INV-09 and the `contract_paths` and `components` additions for owner approval. Run `pnpm test`, `pnpm run validate` and `pnpm run check`.
7. **Archive the Delta:** write `.ai/specs/capabilities/check-contract-change.md` and `.ai/specs/capabilities/check-report.md` from the Delta above.
