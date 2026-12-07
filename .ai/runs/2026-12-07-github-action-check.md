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
- ~~No new `INV-NN` rule (spec A7)~~ — superseded by the owner on 2026-12-07: INV-10 added (Phase 4).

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

- Spec drift: the spec assumed no published CLI had `--base`; `@invariantly/cli@0.0.3` (npm, 2026-12-06) has it, so the Action works today when referenced by SHA. No release tag contains `action.yml` yet (latest tag `cli-v0.0.3`); tagging stays with the owner.
- `check` scans `packages/cli/test/action.test.ts`: test names must carry no `[INV-NN]` marker (fixture data inside strings is not a test name).

## Progress

PR: #43

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles.

### Phase 1: Run script and renderer

- [x] 1.1 Recorded --json fixtures — 414114c
- [x] 1.2 Pure render() with report validation — 414114c
- [x] 1.3 main(): install, run, summary, exit code — 414114c

### Phase 2: Action definition and docs

- [x] 2.1 action.yml and static audit tests — f12aa8f, e3e6ea1 (review fixes)
- [x] 2.2 README, BACKWARD_COMPATIBILITY §7, SECURITY — 8cd15a8, df95473

### Archive

- [x] 3.1 Archive Delta into capabilities/github-action-check.md — 8dcf84d

### Phase 4: Owner decisions on PR #43 (2026-12-07)

- [x] 4.1 INV-10 and contract paths for the Action — b609ed4
- [x] 4.2 Release tag policy and SHA pinning in docs — 4d6050a
- [x] 4.3 Spec corrected: CLI 0.0.3 ships --base — 26b1f40
- [x] 4.4 Follow-up issue for npm-shrinkwrap.json and QA plan on the PR — #44
- [x] 4.5 Delta review fixes: INV-10 guards and env scrubbing — fd34b74
- [x] 4.6 INV-10 reworded and approved; e2e invalid-registry test; private-mirror note in README
- [x] 4.7 QA on real runners in invariantly-dev/action-sandbox (PRs #1, #2): advisory pass, fail naming INV-02, shallow exit 2 + hint
