# Execution plan — check reads pytest invariant markers

Source doc: .ai/specs/2026-12-06-check-pytest-markers.md
Issue: #14

## Goal

`invariantly check` also finds pytest test files, reads their `@pytest.mark.invariant`, skip and xfail markers as text (never running Python), and reports them with vitest markers in the same report, exit codes and `--json` shape.

## Scope

- `packages/cli/src/check.ts` — Python tokenizer, `findPytestTests`, static pytest config reading (`pytest.ini`, `pyproject.toml`, `tox.ini`, `setup.cfg`), discovery and linking. Imports stay exactly as they are (INV-05/INV-06).
- `packages/cli/src/index.ts` — help text, stderr diagnostics.
- `packages/cli/test/check.test.ts`, `packages/cli/test/cli.test.ts` — characterization, unit and `[INV-NN]` behavior tests.
- Docs: `docs/format.md`, `README.md`, `BACKWARD_COMPATIBILITY.md` §4; Delta archive into `.ai/specs/capabilities/`.

## Non-goals

- No new rule in `invariants.yaml`, no schema/format change, no new runtime dependency, no new `--json` field.
- No evaluation of `skipif` conditions, import aliases, conftest hooks, CLI/env pytest options.

## Decisions

- Diagnostics reach the CLI through an optional `warn` callback on `checkFile`, so the `--json` document keeps its shape and warnings go to stderr in both modes.
- A malformed supported pytest config or an unsupported `-m` expression withholds all Python coverage (Python files are not scanned); vitest scanning continues.
- `conftest.py` is never a test file, even when `python_files` would match it.

## Deviations from the spec (safer direction)

- Same-file base classes are followed (spec: inheritance not resolved), so inherited skips and `__test__ = False` are not credited.
- `pytest.toml`, `.pytest.toml` and `.pytest.ini` are read too, in pytest's precedence, so their deselection is honoured.
- Settings outside scope (`python_functions`, `python_classes`, `-k`, `--ignore`, `--deselect`) produce a warning instead of being silently ignored.

## Risks

- An upgrade can turn a green `check` red for repositories with pre-existing pytest markers naming unknown ids — release note in the PR body.
- Static reading misses runtime decisions (documented limits).

## Progress

PR: #24

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles.

### Phase 1: Python scanner

- [x] 1.1 Characterize JS discovery — 9a71e42
- [x] 1.2 Python tokenizer — c31b940
- [x] 1.3 findPytestTests — c31b940

### Phase 2: Discovery, linking and docs

- [x] 2.1 Discovery and pytest configuration — 9114b50
- [x] 2.2 Behavior tests — 9114b50
- [x] 2.3 CLI test — 9114b50
- [x] 2.4 Docs — db17560, 9114b50
- [x] 2.5 Dogfood and gate — 9114b50
- [x] 2.6 Archive the Delta into capability specs — ee9278a

### Phase 3: Review

- [x] 3.1 Independent review and fixes — cf948f0
