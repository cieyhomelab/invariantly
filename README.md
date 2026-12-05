# invariantly

**Keep your app's promises.** invariantly turns the promises an application makes ("a decision always goes through a human review", "missing data never becomes a low score", "history cannot be changed") into a registry of invariants, ties each one to the tests that check it, and makes sure that a change to a promise always reaches a human.

It is built for code written with AI coding agents: the agents may change *how* the app keeps its promises, but not *which* promises it makes without someone noticing.

> **Status: early (0.0.x).** Today invariantly validates the registry format. Repository analysis with agents, test generation, the CI checker and the local panel are being built; see [Roadmap](#roadmap).

The idea comes from contracts in [Truss](https://github.com/finiteloop/truss): people read short, precise promises and machines check that the code keeps them. invariantly brings that way of working to existing Python and TypeScript projects, using ordinary tests.

## Quick start

Requires Node.js 22 or newer.

```bash
npx @invariantly/cli validate            # checks ./invariants.yaml
npx @invariantly/cli validate path/to/invariants.yaml --json
```

Exit codes: `0` valid, `1` invalid registry, `2` usage or file error.

## The registry

`invariants.yaml` lives in your repository and is the source of truth. Format version 0 ([JSON Schema](schema/invariants.v0.schema.json)):

```yaml
version: 0
rules:
  - id: INV-02
    statement: Every lifecycle path from submitted to rejected or proceeding contains a review event.
    source: D36, "AI proposes; people decide"
    rationale: Someone adds a shortcut transition and the AI effectively starts deciding.
    status: approved          # approved | proposed | to-confirm
    check: graph              # example | integration | architecture | graph | property | stateful
    components: [initiative/lifecycle.py]

contract_paths:               # a change here needs a human (label: contract-change)
  - initiative/lifecycle.py
  - invariants.yaml
```

Required for every rule: `id` (`INV-` plus at least two digits, unique), `statement`, `source`, `rationale`.

## What invariantly is not

- **Not an end-to-end UI testing tool.** Tools such as e2e or Playwright check what a user can do through the interface. invariantly guards domain and code-level promises, and gates changes to them. You can use both.
- **Not a hosted service.** It runs on your machine and in your CI.

## Roadmap

- `check`: every rule has a test, every test marker points at an existing rule (CI, no AI).
- Adapters: pytest (with Hypothesis, on your consent) and vitest (with fast-check).
- `analyze` / `propose`: agents read the repository and propose rules for you to approve.
- `generate`: graph, architecture, property and stateful tests, each with a self-test that catches a planted violation.
- `serve`: a local panel on `127.0.0.1` to review rules, runs and pull requests.
- Agents run through the coding-agent CLI you already installed and signed in to (for example Claude Code or Codex), through your own API key, or through a local model. invariantly never handles your credentials.
- Repository code runs in a container by default.

## License

[Apache-2.0](LICENSE)
