# Benchmark checks: five comparable tools (E01-T03)

- Checked on: 2026-12-05
- Checked by: project owner, with an AI assistant reading the public pages linked below
- Question for every tool (A03): does it provide (1) a registry of rules or promises with a source for each, (2) contract paths, i.e. files whose change counts as a change of promise, or (3) a human gate on changes to promises?
- Method: public pages only (articles, abstracts, papers). Repositories were not read and no tool was run. "Not described" means the checked page does not mention it, not that the tool cannot do it.

## Summary

| Reference | What it does well | Registry with sources | Contract paths | Human gate on promise changes | Where it falls short for our users | Link |
|---|---|---|---|---|---|---|
| Agentic PBT (Anthropic / MATS) | Finds real bugs in Python packages: reads code and docs, proposes properties, writes Hypothesis tests, reflects on failures, writes bug reports | No (properties grounded in types, docstrings, names; source per property not recorded) | Not described | No (human review only of published bug reports, after the run) | Bug hunting in libraries, one target at a time; nothing persists as a set of promises or guards later changes | https://www.anthropic.com/research/property-based-testing |
| Spec-Driven PBT | States invariants in natural language from the specification first, then turns them into tests; fewer, more productive tests than code-driven derivation | Not described (invariants come from the spec; no persistent registry described) | Not described | Not described | A test-generation method, not a workflow; no registry, ownership or gating | https://neurips.cc/virtual/2026/171477 |
| Ephyra (Datadog) | Engineers define properties; agents write and improve generators; finds and triages bugs; multi-language | Not described (properties are engineer-defined; no catalogue, owner or source described) | Not described | Not described as a gate (agent asked to "validate, triage and notify"; authors validated reports) | Strong testing engine, but no layer that records which promises exist or who may change them | https://www.datadoghq.com/blog/ai/agentic-property-based-testing-with-ephyra |
| Khwand (GitHub App) | On every push, extracts each Python function's intent (always / never / edge cases), generates adversarial tests, scores stability, opens fix PRs | No (per-function intent spec; no registry or sources described) | Not described | Not described (opens fix PRs; merging not described) | Function-level intent inferred from code, hosted app, Python-first; no project-level promises or gate | https://dev.to/fahadhafeeezofficial/i-built-a-github-app-that-auto-generates-adversarial-tests-for-ai-written-code-heres-how-it-works-3371 |
| CODE-AUGUR (NUS) | Agent states security invariants behind "secure" verdicts and commits them as in-source assertions with unique ids; fuzzing tries to falsify them; re-checked in later revisions | Partly (persistent ids in source, tied to a threat model; no per-invariant source or justification format) | Not described | No (no human review of invariants described; no gate on later changes) | Security only, C/C++, JVM, Go, Rust; invariants live as assertions, not as a human-readable registry | https://arxiv.org/html/2606.18619 |

## Result for A03

None of the five checked tools describes the governance layer that invariantly claims: a human-readable registry with a source per rule, contract paths, and a human gate on changes to promises. The closest is CODE-AUGUR, which keeps invariants with stable ids in the source and re-checks them in later revisions, but without human review or a gate, and only for security.

Status: **not contradicted for these five tools.** This does not test A03 against tools that were not checked (for example architecture-rule tools or code-owner and policy tools). A wider search is still open.

## What this suggests for the product (owner to decide)

- Spec-Driven PBT supports the approach "state the promise first, then look at the code" for `propose`, and gives a reason to prefer specs and decisions over code as the source of rules (R07).
- Ephyra and agentic PBT are possible engines under the `property` check type rather than competitors; invariantly would sit above them as the registry and gate.
- CODE-AUGUR's stable ids in source are close to our `[INV-NN]` test markers; worth a look when designing `check`.

## Notes per tool

### Agentic PBT (Anthropic Frontier Red Team, MATS)
- Published 2026-01-14; paper arXiv 2510.09907; code github.com/mmaaz-git/agentic-pbt.
- A custom Claude Code command takes one Python file, module or function; reads it with its docs; proposes properties; writes Hypothesis tests; runs them; reflects; writes a bug report when confident.
- Human review: three expert reviewers checked each published bug candidate after the run. No approval step inside the agent loop.

### Spec-Driven PBT
- NeurIPS 2026 entry (abstract only checked). Invariants are written in natural language from the specification (a detailed prompt or PRD) before the implementation is inspected; evaluated on 25 applications from ViBench.
- Language, code release, registry, review and gating: not stated on the page.

### Ephyra (Datadog)
- Blog post 2026-11-24; open source research project at github.com/datadog-labs/ephyra (licence not named on the page); experimental, not a supported Datadog product; written in Rust, tests software in several languages; paper arXiv 2611.23282.

### Khwand
- dev.to article (June, year not explicit). GitHub App on push webhooks; tree-sitter extraction of changed Python files; ReAct agent writes an intent spec per function; planner agent writes adversarial tests using a database of past failure patterns; stability score over 7 dimensions; LangGraph fix loop opens fix PRs. Free during early access at khwand.com; licence not stated.

### CODE-AUGUR
- "CODE-AUGUR: Agentic Vulnerability Detection via Specification Inference", Luo, Zafar, Wolff, Roychoudhury (National University of Singapore); date not stated on the page (around mid-2026). Invariants become tagged assertions in the project's native language; a guided fuzzer tries to falsify them. Release and licence not stated.
