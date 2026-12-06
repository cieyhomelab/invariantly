# Execution plan — `invariantly check --base` reports a contract change

Source doc: .ai/specs/2026-12-06-check-base-contract-change.md
Issue: #15 (E02-S03) · Spec PR: #35 (merged)
Status: in-progress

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

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles.

### Phase 1: Versioned JSON and structured warnings

- [x] 1.1 Characterization test for check --json warnings — 288aafb
- [x] 1.2 Warning type and collected warnings in checkFile — 485ab5a
- [x] 1.3 schemaVersion and warnings in the JSON output — cfee61e

### Phase 2: Read-only git object reader

- [ ] 2.1 git.ts discovery, refs and loose objects
- [ ] 2.2 Pack files and alternates
- [ ] 2.3 Merge base and tree diff
- [ ] 2.4 Fail closed and read-only guards

### Phase 3: --base and the contract-change report

- [ ] 3.1 --base flag and exit-2 cases
- [ ] 3.2 contract-path reasons
- [ ] 3.3 registry reasons
- [ ] 3.4 marker-removed and skip-added reasons
- [ ] 3.5 Human and JSON output for --base
- [ ] 3.6 Docs and registry proposals
- [ ] 3.7 Archive the Delta
