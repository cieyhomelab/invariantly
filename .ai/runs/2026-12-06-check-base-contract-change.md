# Execution plan — `invariantly check --base` reports a contract change

Source doc: .ai/specs/2026-12-06-check-base-contract-change.md
Issue: #15 (E02-S03) · Spec PR: #35 (merged)
Status: complete

## Goal

`invariantly check --base <ref>` compares the merge base of `<ref>` and `HEAD` with `HEAD` and reports, advisory only, whether the change touches a promise (`contract-path`, `registry`, `marker-removed`, `skip-added`). `check --json` and `validate --json` gain `schemaVersion: 1`; `check --json` gains a structured `warnings[]` and, with `--base`, `contractChange`.

## Scope

- `packages/cli/src/check.ts` (warnings, exports for `base.ts`), `index.ts` (flag, JSON shape, output), new `git.ts` (read-only object reader), new `base.ts` (contract-change computation).
- Tests in `packages/cli/test/` (`cli.test.ts`, `check.test.ts`, new `git.test.ts`, new `base.test.ts`).
- Docs: `README.md`, `docs/format.md`, `BACKWARD_COMPATIBILITY.md`; registry proposals in `invariants.yaml` (INV-09 `proposed`, `contract_paths` and `components` additions) for owner approval on the PR.
- Delta archive: `.ai/specs/capabilities/check-contract-change.md`, `.ai/specs/capabilities/check-report.md`.

## Non-goals

- Spawning `git`, any new runtime dependency, comparing the working tree, rename detection, reftable / SHA-256 / multi-pack-index support.
- The GitHub Action (#16) and invariantly's own CI gate (#17).
- Changing exit codes because of a contract change (OD-01).

## Implementation Plan

Phase 1 and Phase 2 touch disjoint files and are implemented in parallel by dispatched sub-tasks, then merged; Phase 3 builds on both.

### Phase 1 — Versioned JSON and structured warnings
1.1 Characterization test: `check --json` with a `skipif` test writes the warning to stderr and one JSON document to stdout (green on unchanged code, own commit).
1.2 `Warning` type; `checkFile` collects `warnings` at the four sites; `warn` callback kept; unit tests per code.
1.3 `index.ts`: `schemaVersion: 1` on both `--json` outputs, `warnings` on `check --json`, no stderr warnings in JSON mode; update the 1.1 test.

### Phase 2 — Read-only git object reader
2.1 `git.ts` basics: discovery (`.git` dir/file, `commondir`), loose refs, `packed-refs`, ref resolution order, loose objects.
2.2 Pack files: v2 `.idx`, `OFS_DELTA`, `REF_DELTA`, alternates.
2.3 Merge base (`.git/shallow`) and recursive tree diff, compared with real git on randomized fixtures.
2.4 Fail closed (reftable, SHA-256, missing object); `[INV-05]` byte-identical `.git` test; `git.ts` in the `[INV-06]` import test with `node:zlib`.

### Phase 3 — `--base` and the contract-change report
3.1 `--base` flag parsing and exit-2 cases (`validate`, leading `-`, missing ref / merge base).
3.2 `contract-path` reasons: glob matcher, union of base and HEAD patterns.
3.3 `registry` reasons incl. invalid-HEAD rule (OD-03).
3.4 `marker-removed` / `skip-added` for vitest and pytest, moves, PA-07, lexical fault.
3.5 Human output for `--base` and stable reason order; JSON `changed: false`.
3.6 Docs and registry proposals; full validation gate.
3.7 Archive the Delta into `.ai/specs/capabilities/`.

## Risks

- Home-grown git reader may misread complex repositories → fails closed (exit 2) and is cross-checked against real `git` in tests.
- `--json` warnings move off stderr (approved contract change on #15).
- Contract paths touched → `contract-change` label, human merge required.

## Progress

PR: #37

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles.

### Phase 1: Versioned JSON and structured warnings

- [x] 1.1 Characterization test for check --json warnings — 288aafb
- [x] 1.2 Warning type and collected warnings in checkFile — 485ab5a
- [x] 1.3 schemaVersion and warnings in the JSON output — cfee61e

### Phase 2: Read-only git object reader

- [x] 2.1 git.ts discovery, refs and loose objects — 50e9f64
- [x] 2.2 Pack files and alternates — 50e9f64
- [x] 2.3 Merge base and tree diff — 50e9f64, bb6c9aa
- [x] 2.4 Fail closed and read-only guards — bb6c9aa, 0e138af

### Phase 3: --base and the contract-change report

- [x] 3.1 --base flag and exit-2 cases — 6768386, 0e138af
- [x] 3.2 contract-path reasons — 6768386, 0e138af
- [x] 3.3 registry reasons — 6768386, 0e138af
- [x] 3.4 marker-removed and skip-added reasons — 6768386, 0e138af
- [x] 3.5 Human and JSON output for --base — 0e138af, 9ef0e31
- [x] 3.6 Docs and registry proposals — 2717102
- [x] 3.7 Archive the Delta — c82c7ce

## Implementation notes

- Phases 1 and 2 ran as parallel sub-tasks on disjoint files and were merged after review; Phase 3 was done in the parent.
- `--base` is computed in `index.ts` (before coverage, so an unknown ref prints no report) rather than through `checkFile(options.base)` as the spec sketched: `check.ts` would otherwise import `base.ts`, which imports `check.ts`, and the `[INV-05]` import pin on `check.ts` would have to widen. Behaviour is identical; `check.ts` is not a package export.
- Which changed files count as tests uses today's discovery rules and the pytest configuration in the working tree (what coverage uses), not the pytest config blob at `HEAD`; they differ only with an uncommitted pytest config edit.
- Human wording adopts prototype PA-01 (`⚑ contract-change since <ref>: N reason(s)` / `✔ no contract change since <ref>`) and PA-11 (`base ref not found: <ref> …; fetch it first, e.g. git fetch origin <name>`).
- `mergeBase` on a criss-cross history picks one of `git merge-base --all` (newest committer date, then lowest id).
- Independent review (verdict: changes) found two HIGH and two MEDIUM issues — move-and-skip missed, REF_DELTA cycle OOM, exponential glob matcher, reason invented from a lexical fault — all fixed with tests in the review-fix commits. Known LOW limits left: pytest config is read from the working tree; a FIFO planted under `.git` could block a read.
