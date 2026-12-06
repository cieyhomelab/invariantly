# Benchmark — five comparable tools, checked 2026-12-05 by project owner

- Tag: `[BENCHMARK]` (E01-T03, A03)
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
| Qodo Rules System | AI code review that discovers a team's engineering standards and enforces them on PRs, with a view of rule violations across PRs | No (codified standards, not a domain invariant registry; no source per rule described) | Not described | No (no human gate on rule changes described) | Overlap: codified rules. Difference: rules are style and engineering standards checked by an AI reviewer, not domain promises with tests; no human gate on changing them. Added 2026-12-06 from a podcast note; product pages not checked | https://www.qodo.ai/podcasts/closing-the-gap-ai-agent-hype-and-production-reality/ (see `../sources/2026-12-06-public-sources-agentic-review.md`) |
| Central rule repo + deterministic post-generation hook (DIY, Paul Duvall) | Rules kept in a central repository, loaded by context; a non-LLM rule engine runs as a hook after generation and the agent fixes what it flags | Not described (central rule repository; source per rule not described) | Not described | Not described | A DIY pattern, not a product; deterministic enforcement but no registry format, contract paths or gate on rule changes described. Added 2026-12-06 from a podcast note | https://www.qodo.ai/?p=20632 (see `../sources/2026-12-06-public-sources-agentic-review.md`) |

## Result for A03

None of the five checked tools describes the governance layer that invariantly claims: a human-readable registry with a source per rule, contract paths, and a human gate on changes to promises. The closest is CODE-AUGUR, which keeps invariants with stable ids in the source and re-checks them in later revisions, but without human review or a gate, and only for security.

Status: **not contradicted for these five tools.** This does not test A03 against tools that were not checked (for example architecture-rule tools or code-owner and policy tools). A wider search is still open.

## What this suggests for the product (owner to decide)

- Spec-Driven PBT supports the approach "state the promise first, then look at the code" for `propose`, and gives a reason to prefer specs and decisions over code as the source of rules (R07).
- Ephyra and agentic PBT are possible engines under the `property` check type rather than competitors; invariantly would sit above them as the registry and gate.
- CODE-AUGUR's stable ids in source are close to our `[INV-NN]` test markers; worth a look when designing `check`.

## Per-tool checks

## Benchmark — Agentic PBT (Anthropic / MATS), checked 2026-12-05 by project owner

- Link: https://www.anthropic.com/research/property-based-testing
- What it does for our users' job, in one paragraph: Anthropic Frontier Red Team with MATS; published 2026-01-14; paper arXiv 2510.09907; code github.com/mmaaz-git/agentic-pbt. A custom Claude Code command takes one Python file, module or function; reads it with its docs; proposes properties; writes Hypothesis tests; runs them; reflects; writes a bug report when confident. Human review: three expert reviewers checked each published bug candidate after the run. No approval step inside the agent loop.
- What it does well: Finds real bugs in Python packages: reads code and docs, proposes properties, writes Hypothesis tests, reflects on failures, writes bug reports.
- Where it falls short for our users: Bug hunting in libraries, one target at a time; nothing persists as a set of promises or guards later changes. Registry with sources: no (properties grounded in types, docstrings, names; source per property not recorded). Contract paths: not described. Human gate on promise changes: no (human review only of published bug reports, after the run).
- Pricing or model, as shown on the date checked: Research project; code published at github.com/mmaaz-git/agentic-pbt (licence not recorded in this check).
- Screens worth keeping as references (paths beside this file): none saved.

## Benchmark — Spec-Driven PBT, checked 2026-12-05 by project owner

- Link: https://neurips.cc/virtual/2026/171477
- What it does for our users' job, in one paragraph: NeurIPS 2026 entry (abstract only checked). Invariants are written in natural language from the specification (a detailed prompt or PRD) before the implementation is inspected; evaluated on 25 applications from ViBench. Language, code release, registry, review and gating: not stated on the page.
- What it does well: States invariants in natural language from the specification first, then turns them into tests; fewer, more productive tests than code-driven derivation.
- Where it falls short for our users: A test-generation method, not a workflow; no registry, ownership or gating. Registry with sources: not described (invariants come from the spec; no persistent registry described). Contract paths: not described. Human gate on promise changes: not described.
- Pricing or model, as shown on the date checked: Research paper; code release not stated on the page.
- Screens worth keeping as references (paths beside this file): none saved.

## Benchmark — Ephyra (Datadog), checked 2026-12-05 by project owner

- Link: https://www.datadoghq.com/blog/ai/agentic-property-based-testing-with-ephyra
- What it does for our users' job, in one paragraph: Blog post 2026-11-24; open source research project at github.com/datadog-labs/ephyra; experimental, not a supported Datadog product; written in Rust, tests software in several languages; paper arXiv 2611.23282. Engineers define properties; agents write and improve generators; finds and triages bugs.
- What it does well: Engineers define properties; agents write and improve generators; finds and triages bugs; multi-language.
- Where it falls short for our users: Strong testing engine, but no layer that records which promises exist or who may change them. Registry with sources: not described (properties are engineer-defined; no catalogue, owner or source described). Contract paths: not described. Human gate on promise changes: not described as a gate (agent asked to "validate, triage and notify"; authors validated reports).
- Pricing or model, as shown on the date checked: Open source research project; licence not named on the page.
- Screens worth keeping as references (paths beside this file): none saved.

## Benchmark — Khwand (GitHub App), checked 2026-12-05 by project owner

- Link: https://dev.to/fahadhafeeezofficial/i-built-a-github-app-that-auto-generates-adversarial-tests-for-ai-written-code-heres-how-it-works-3371
- What it does for our users' job, in one paragraph: dev.to article (June, year not explicit). GitHub App on push webhooks; tree-sitter extraction of changed Python files; ReAct agent writes an intent spec per function; planner agent writes adversarial tests using a database of past failure patterns; stability score over 7 dimensions; LangGraph fix loop opens fix PRs.
- What it does well: On every push, extracts each Python function's intent (always / never / edge cases), generates adversarial tests, scores stability, opens fix PRs.
- Where it falls short for our users: Function-level intent inferred from code, hosted app, Python-first; no project-level promises or gate. Registry with sources: no (per-function intent spec; no registry or sources described). Contract paths: not described. Human gate on promise changes: not described (opens fix PRs; merging not described).
- Pricing or model, as shown on the date checked: Free during early access at khwand.com; licence not stated.
- Screens worth keeping as references (paths beside this file): none saved.

## Benchmark — CODE-AUGUR (NUS), checked 2026-12-05 by project owner

- Link: https://arxiv.org/html/2606.18619
- What it does for our users' job, in one paragraph: "CODE-AUGUR: Agentic Vulnerability Detection via Specification Inference", Luo, Zafar, Wolff, Roychoudhury (National University of Singapore); date not stated on the page (around mid-2026). The agent states security invariants behind "secure" verdicts and commits them as in-source assertions with unique ids in the project's native language; a guided fuzzer tries to falsify them; they are re-checked in later revisions.
- What it does well: Agent states security invariants behind "secure" verdicts and commits them as in-source assertions with unique ids; fuzzing tries to falsify them; re-checked in later revisions.
- Where it falls short for our users: Security only, C/C++, JVM, Go, Rust; invariants live as assertions, not as a human-readable registry. Registry with sources: partly (persistent ids in source, tied to a threat model; no per-invariant source or justification format). Contract paths: not described. Human gate on promise changes: no (no human review of invariants described; no gate on later changes).
- Pricing or model, as shown on the date checked: Research paper; release and licence not stated.
- Screens worth keeping as references (paths beside this file): none saved.
