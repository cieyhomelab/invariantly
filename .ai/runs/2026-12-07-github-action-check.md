# Execution plan — GitHub Action runs `invariantly check` on every pull request

Source doc: .ai/specs/2026-12-06-github-action-check.md
Issue: #16 · Spec PR: #39 (merged)

## Goal

Ship a composite GitHub Action (`action.yml` at the root + `action/run.mjs`) that installs the pinned `@invariantly/cli`, runs `check --json --base <PR base SHA>`, writes a job summary with an advisory contract-change section, and fails the job only on CLI exit 1/2 or runner errors.

## Scope

- New: `action.yml`, `action/run.mjs`, `packages/cli/test/action.test.ts` (+ fixtures inline).
- Docs: README "Run it in GitHub Actions", `BACKWARD_COMPATIBILITY.md` §7, `SECURITY.md` threat-model line.
- Archive the spec Delta into `.ai/specs/capabilities/github-action-check.md`.

## Non-goals

- No CLI source, schema, registry or contract-path change; no runtime dependency.
- No version bump, publish or tag (owner, Phase 3 of the spec).
- No change to `.github/workflows/ci.yml` (#17).
- No new `INV-NN` rule (spec A7; proposed to the owner instead).

## Implementation Plan

### Phase 1: Run script and renderer

1. Recorded `--json` fixtures (pass, untested, unknown marker, invalid registry, every reason kind, warnings; derived unknown kind/code; exit-2 stderr).
2. Pure `render({ stdout, stderr, exit, base, version })` in `action/run.mjs` with strict report validation; unit tests.
3. `main()`: env inputs, Action-local version, `npm install --ignore-scripts` phase, run CLI, write summary/log; end-to-end tests with a fake `npm`.

### Phase 2: Action definition and docs

4. `action.yml` (Node ≥ 22 detection, conditional `actions/setup-node`, inputs through `env:`) and static audit tests.
5. README, `BACKWARD_COMPATIBILITY.md` §7, `SECURITY.md`.

### Archive

6. Archive the Delta into `.ai/specs/capabilities/github-action-check.md`.

## Risks

- No published CLI has `--base` yet; with default inputs the Action exits `2` until the owner releases a version that has it (spec Risks, release gate).
- `check` scans `packages/cli/test/action.test.ts`: test names must carry no `[INV-NN]` marker (fixture data inside strings is not a test name).

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles.

### Phase 1: Run script and renderer

- [ ] 1.1 Recorded --json fixtures
- [ ] 1.2 Pure render() with report validation
- [ ] 1.3 main(): install, run, summary, exit code

### Phase 2: Action definition and docs

- [ ] 2.1 action.yml and static audit tests
- [ ] 2.2 README, BACKWARD_COMPATIBILITY §7, SECURITY

### Archive

- [ ] 3.1 Archive Delta into capabilities/github-action-check.md
