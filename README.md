<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/invariantly-dev/invariantly/main/docs/assets/invariantly-logo-dark.svg">
    <img src="https://raw.githubusercontent.com/invariantly-dev/invariantly/main/docs/assets/invariantly-logo-light.svg" alt="invariantly" width="360">
  </picture>
</p>

<p align="center">
  <strong>Your app makes promises. invariantly keeps them.</strong>
</p>

invariantly turns the promises an application makes ("an order is never shipped before it is paid", "a refund never exceeds what was paid", "the audit log cannot be changed") into a registry of invariants, ties each one to the tests that check it, and makes sure that a change to a promise always reaches a human.

It is built for code written with AI coding agents: the agents may change *how* the app keeps its promises, but not *which* promises it makes without someone noticing.

> **Status: early (0.0.x).** Today invariantly validates the registry format, checks that every rule has a vitest or pytest test, reports (advisory) whether a branch changes a promise (`check --base`), and reports whether the Claude CLI that agent commands will use starts. A GitHub Action that runs `check` on pull requests is on `main` but not in a release tag yet. Repository analysis with agents, test generation and the local panel are being built; see [Roadmap](#roadmap).

The idea comes from contracts in [Truss](https://github.com/finiteloop/truss): people read short, precise promises and machines check that the code keeps them. invariantly brings that way of working to existing Python and TypeScript projects, using ordinary tests.

## Quick start

Requires Node.js 22 or newer.

```bash
npx @invariantly/cli validate            # checks ./invariants.yaml
npx @invariantly/cli validate path/to/invariants.yaml --json
```

Exit codes: `0` valid, `1` invalid registry, `2` usage or file error.

### Check that every rule has a test

```bash
npx @invariantly/cli check               # validates ./invariants.yaml, then links tests to rules
npx @invariantly/cli check path/to/invariants.yaml --json
npx @invariantly/cli check --base main    # also reports whether this branch changes a promise
```

A test guards a rule when its name, or the name of an enclosing `describe`, carries the rule id in brackets: `it("[INV-02] reports every missing field", …)`. `check` validates the registry first, then scans every `*.test.*` and `*.spec.*` file (`.ts`, `.tsx`, `.mts`, `.cts`, `.js`, `.jsx`, `.mjs`, `.cjs`) under the registry's directory, skipping `node_modules`, `dist`, `build`, `coverage` and dot-directories. It reports, in one run, every rule without an active test (a test that is skipped, todo, has no body or sits in a skipped `describe` does not count) and every marker that names a rule not in the registry.

pytest tests are found too (`test_*.py`, `*_test.py`) and marked with `@pytest.mark.invariant("INV-02")`. `check` reads the markers as text and combines them with vitest markers in one report. See [docs/format.md](docs/format.md#linking-tests-to-rules) for what is supported.

`check` only reads files as text: it never runs or imports your tests, writes no file and makes no network or AI call, so it is safe in CI.

A test file the scanner cannot read, such as one with an unterminated string or unbalanced brackets, gives a `lexical-fault` warning and supplies no coverage.

A passing `check` means every rule has an active marked test, not that the test would catch a violation of the rule; verifying linked tests against planted violations is planned (see [Roadmap](#roadmap)).

Exit codes: `0` valid registry and every rule linked, `1` invalid registry, a rule without an active test or an unknown marker, `2` usage or file error. With `--json`, stdout carries one document: `schemaVersion` (`1`), the `validate` fields (`file`, `ok`, `ruleCount`, `problems`) plus `testFileCount`, `untested[]` (`id`, `path`, `skipped`), `unknownMarkers[]`, `links[]` (`id`, `file`, `line`, `test`, `active`) and `warnings[]` (`code`, `message`, `path`, `line?`). In `--json` mode warnings go into `warnings[]` and not to stderr. `validate --json` carries `schemaVersion` too.

### Report a contract change

```bash
npx @invariantly/cli check --base main
```

With `--base <ref>`, `check` also compares the merge base of `<ref>` and `HEAD` with `HEAD` and reports whether the change is a contract change, one reason per finding:

- `contract-path`: a changed file matches a `contract_paths` glob (the human report names the glob);
- `registry`: a rule was added, removed, or had its `statement` or `status` changed, or the `contract_paths` list changed;
- `marker-removed`: a guarding test was deleted or renamed so it no longer carries the marker;
- `skip-added`: a guarding test was newly skipped.

The result is advisory: it never changes the exit code. This is an interim setting while the maintainers pilot the tool: a contract change, for any of the reasons above, is reported but does not stop the check, while a rule without an active test does (exit `1`); whether a contract change should stop the check will be reviewed after the first pilot month. `--base` compares commits only, not uncommitted edits. It reads git objects directly from `.git` without running `git`, so repository git configuration cannot run commands and no object is ever fetched. An unknown ref or a missing merge base (for example in a shallow CI checkout: fetch with `fetch-depth: 0`) exits `2`, as do reftable and SHA-256 repositories, which the reader does not support yet. With `--json` the document gains `contractChange` (`changed`, `reasons[]` of `{ kind, path, ruleId? }`). `reasons[].kind` and `warnings[].code` are open sets: ignore values you do not know.

### Check that the Claude CLI starts

```bash
npx @invariantly/cli doctor
```

The planned agent commands (`analyze`, `propose`) will run the `claude` CLI you installed and signed in to yourself. `doctor` tells you up front whether that CLI is there and starts: it looks for an executable `claude` in the absolute entries of your `PATH` (relative entries such as `.` are skipped), runs it once as `claude --version` with no input and a 10-second timeout, and prints the version line and the path it ran:

```text
✔ Claude CLI starts — 2.1.211 (Claude Code) at /usr/local/bin/claude
  sign-in: not checked; invariantly never reads agent credentials
```

`doctor` does not check whether you are signed in, never opens the CLI's configuration or credential files, runs no other `claude` command, adds nothing to its environment or arguments, makes no model call and installs nothing (rule INV-11). If `claude` is missing it points to the install page, <https://code.claude.com/docs/en/setup>. Agent commands do not run in CI: when the `CI` variable is set to anything but empty, `false` or `0`, `doctor` stops before looking for `claude`; in CI, use `invariantly check`. If your CI runner does not set `CI` itself, set `CI=true`. Native Windows is not supported in this release; use macOS, Linux or WSL.

Exit codes: `0` the Claude CLI starts, `2` usage error, `claude` missing or not usable (non-zero exit, timeout, no version line), `CI` set, or native Windows. `doctor` does not use `1` and takes no file and no `--json`.

### How the planned agent commands will run `claude`

> **Planned.** No command uses this yet; the planned `analyze` and `propose` commands will. Nothing below changes what the current release does.

Agent commands run the `claude` CLI you installed and signed in to yourself. invariantly does not sign it in, does not choose how it authenticates and never reads its credentials. You are responsible for staying within your own agreement with the provider when your CLI runs through invariantly. invariantly passes your environment to the CLI unchanged, so if `ANTHROPIC_API_KEY` is set in your shell, your CLI may use that key and bill API usage to it.

The runner starts only the `claude` that `doctor` finds, in the analysed repository, without a shell, and writes the prompt to its standard input:

```text
claude -p --output-format json --json-schema <candidate format> --tools Read,Grep,Glob
       --disallowedTools 'mcp__*' --permission-mode dontAsk --strict-mcp-config
       --setting-sources user --no-session-persistence
```

- **Read-only.** The agent gets only the `Read`, `Grep` and `Glob` tools: no shell, no file edits, no web access and no MCP servers. Anything that would need a permission prompt is refused, and a run that reports a refused tool is rejected. invariantly itself writes no file.
- **The repository cannot configure your CLI.** `--setting-sources user` and `--strict-mcp-config` load your own user settings but not the analysed repository's `.claude/settings.json`, `.claude/settings.local.json` or `.mcp.json`, so hooks, `env` values or an `apiKeyHelper` set there are not used. Sign-in configured only in a repository's project settings is not used either.
- **Bounded.** One agent at a time by default, never more than two at once, each started once and never retried. Each agent is stopped after 15 minutes, and its output is limited to 4 MiB.
- **Output is data.** The result is checked against the candidate format before use and is never executed. invariantly prints only its own messages, never the CLI's text.
- **Never in CI.** When `CI` is set to anything but empty, `false` or `0`, agent commands stop before looking for `claude`.

Exit codes for agent commands: `0` candidate rules produced; `1` the agent ran but its output is empty, invalid or used a refused tool; `2` usage or environment error: `CI` set, native Windows, `claude` missing or not usable, the CLI reports it is not signed in or fails, or the timeout. If the CLI rejects one of these flags, update it yourself; the Claude Code version they were verified with will be named here after the maintainers' manual check.

## Run it in GitHub Actions

> **Not in a release tag yet.** No `vX.Y.Z` tag of this repository contains `action.yml` yet; until the first one, reference the Action by a commit SHA on `main`. The Action runs the CLI version in its own `packages/cli/package.json` (today `@invariantly/cli@0.0.4`, which has `--base`).

This repository ships a composite GitHub Action at its root. One step after `actions/checkout` runs `invariantly check --base <the PR's base commit>` with a pinned `@invariantly/cli`:

```yaml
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
      - uses: invariantly-dev/invariantly@<full commit SHA>   # vX.Y.Z — recommended: pin the SHA of a release tag
        # with:
        #   file: invariants.yaml
```

- **`fetch-depth: 0` is required.** `--base` needs the PR's base commit and the merge base in the checkout. The default shallow checkout lacks them, and the job then fails with exit `2` and a hint to set `fetch-depth: 0` on `actions/checkout`.
- **Coverage gates the job.** The job fails when `check` exits `1` (invalid registry, a rule without an active test, an unknown marker) or `2` (usage or file error, missing history, install failure, unexpected CLI output). The job summary lists the untested rules, unknown markers and warnings.
- **A contract change is advisory.** If the PR changes a promise, the summary shows a "Contract change (advisory — does not fail this job)" section with one line per reason. It never fails the job and the Action applies no label.
- **Versions and pinning.** Action releases are tagged `vX.Y.Z`, and tag `vX.Y.Z` runs `@invariantly/cli@X.Y.Z` (the version in that tag's `packages/cli/package.json`). The `cli-vX.Y.Z` tags mark npm publishes of the CLI and are not Action references. There is no moving major tag (such as `v0`) before 1.0. **Recommended:** pin the full commit SHA of a `vX.Y.Z` tag, with the tag in a comment, since tags can move and the job downloads `@invariantly/cli` from npm at run time (install scripts disabled).
- **Minimal trust.** The Action needs only `contents: read`. It reads no token and no secret, drops credential-looking variables (`*TOKEN*`, `*SECRET*`, `*_AUTH*`, …) from the environment it gives npm and the CLI, and makes no AI call. Because credential-like variables are removed before npm runs, authenticated or private npm mirrors are not supported. It pins `@invariantly/cli` exactly; the CLI's own dependencies resolve within their semver ranges at run time.
- **Events.** Use `pull_request`. `pull_request_target` is unsupported and exits `2`: its default checkout is the base branch, so it would check the wrong code. On `push` and `workflow_dispatch` the Action runs coverage only, and the summary says the contract change was not evaluated.
- **Input.** `file` (default `invariants.yaml`) is the registry path relative to the workspace. There are no outputs.
- **Runners.** The Action is tested on ubuntu-latest only.

## The registry

`invariants.yaml` lives in your repository and is the source of truth. Format version 0 ([JSON Schema](schema/invariants.v0.schema.json)):

```yaml
version: 0
rules:
  - id: INV-02
    statement: Every path through the order lifecycle to shipped passes through payment captured.
    source: ADR-007, "no shipping on credit"
    rationale: Someone adds a shortcut transition and goods leave the warehouse unpaid.
    status: approved          # approved | proposed | to-confirm
    check: graph              # example | integration | architecture | graph | property | stateful
    components: [orders/lifecycle.ts]

contract_paths:               # a change here needs a human (label: contract-change)
  - orders/lifecycle.ts
  - invariants.yaml
```

Required for every rule: `id` (`INV-` plus at least two digits, unique), `statement`, `source`, `rationale`.

## What invariantly is not

- **Not an end-to-end UI testing tool.** Tools such as e2e or Playwright check what a user can do through the interface. invariantly guards domain and code-level promises, and gates changes to them. You can use both.
- **Not a hosted service.** It runs on your machine and in your CI.

## Roadmap

- A report of contract changes in a pull request.
- Adapters: pytest (with Hypothesis, on your consent) and vitest (with fast-check).
- `analyze` / `propose`: agents read the repository and propose rules for you to approve.
- `generate`: graph, architecture, property and stateful tests, each with a self-test that catches a planted violation.
- Verification: run each linked test against a planted violation, so a rule counts as verified only when its test fails, not just linked.
- `serve`: a local panel on `127.0.0.1` to review rules, runs and pull requests.
- Agents run through the coding-agent CLI you already installed and signed in to (for example Claude Code or Codex), through your own API key, or through a local model. invariantly never handles your credentials.
- Repository code runs in a container by default.

## License

[Apache-2.0](LICENSE)

Trademarks: see [TRADEMARKS.md](TRADEMARKS.md) for how the invariantly name and logo may be used.
