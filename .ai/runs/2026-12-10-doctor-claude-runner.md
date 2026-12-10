# Execution plan — `invariantly doctor` (Claude CLI check) with INV-11

Source doc: .ai/specs/2026-12-10-doctor-claude-runner.md
Issue: #67 (E03-S01, epic #66)

## Goal

Ship `invariantly doctor`: it finds `claude` on `PATH`, runs `claude --version` with no input and a 10 s timeout, and reports whether the Claude CLI starts (exit `0`) or why not (exit `2`). It never touches agent credentials. INV-11 makes that boundary a tested promise.

## Scope

- New `packages/cli/src/doctor.ts` (`diagnose(env, probe)` + real probe), wired into `packages/cli/src/index.ts`.
- Tests: `packages/cli/test/doctor.test.ts` (unit, fake probe), CLI tests in `cli.test.ts`, `[INV-11]` file-trace tests with a `fs-trace.mjs` preload and a negative control.
- `invariants.yaml`: INV-11 and `packages/cli/src/doctor.ts` under `contract_paths`.
- Docs: README Usage, `BACKWARD_COMPATIBILITY.md` §2/§4, `SECURITY.md` threat model line.
- Archive the Delta into `.ai/specs/capabilities/doctor.md`.

## Non-goals

- No sign-in check (`claude auth status`), no `--json` for `doctor`, no minimum version, no Windows support, no container check (A06), no runner (#69), no version bump.

## Implementation Plan

### Phase 1: doctor command and credential rule

1. Core: `doctor.ts` with `diagnose` and real probe; unit tests.
2. CLI wiring: `doctor` command, usage errors, output, exit mapping, `--help`; CLI tests with a fake `claude`.
3. Credential boundary tests `[INV-11]` with an fs-trace preload and a negative control.
4. INV-11 and the `contract_paths` entry in `invariants.yaml`.
5. Docs: README, BACKWARD_COMPATIBILITY.md, SECURITY.md.
6. Archive the Delta into `.ai/specs/capabilities/doctor.md`.

## Risks

- Found during the gate: the `[INV-06]` import test also covers `index.ts` (the spec said it did not), and it banned any `import()` there. Decision: `index.ts` loads `doctor.js` (the only module that starts a process) lazily; the static test keeps every restriction and allows exactly one more dynamic import, `./doctor.js`; a new `[INV-06]` runtime test traces module resolution and proves `check`/`validate` resolve no network or process module. This changes a guarding test, so it needs the maintainer's explicit approval (AGENTS.md: never weaken an `[INV-NN]` test).

- Review (independent task 0ae41ee3) fixes: `[INV-06]` static test now pins one `import("./doctor.js")` inside the `doctor` branch and the runtime test covers `check`/`validate` error paths and `--json` (a doctor import on the missing-file path is killed); the fs-trace preload records child processes and `[INV-11]` asserts exactly one spawn (`claude --version`); the import-trace preload fails loudly below Node 22.15; output strips control characters from the path. Documented limit: the 10 s timeout kills the `claude` process itself, not a background process it started.
- Contract-change PR (new rule, new contract path): needs maintainer approval before merge.
- The fs trace sees only the `invariantly` process's public `fs` calls, not native code or the child process (spec, Risks).
- Module loading reads dependency files from `node_modules` (outside the package); `index.ts` therefore loads the validate/check modules only for those commands, so `doctor` opens files only in its package.

## Progress

PR: #75

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles.

### Phase 1: doctor command and credential rule

- [x] 1.1 Core doctor module and unit tests — 708564f
- [x] 1.2 CLI wiring and CLI tests — 25a89fb, 975fa04
- [x] 1.3 INV-11 credential boundary tests — 91df65c
- [x] 1.4 INV-11 rule and contract path — 318544c
- [x] 1.5 Docs — 9bb4ffe, 34f500a
- [x] 1.6 Archive the Delta — 53179a8
