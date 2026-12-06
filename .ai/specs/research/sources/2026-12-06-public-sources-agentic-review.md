# Public sources: The Agentic Review (Qodo) podcast

- Date reviewed: 2026-12-06
- Related: issue #8 (do developers outside the project feel AI agents silently breaking intended rules?), assumptions A01 (core pain) and A03 (alternatives / competitors)
- Evidence type: public secondary source (podcast transcripts published on qodo.ai). Not an interview; does not count as a first-hand A01 case.
- Note: the host company sells an AI code review product with a rules system. Treat statements about "rules as guardrails" as partly promotional.

## Episodes reviewed

| Episode | Guest | Date | Link |
|---|---|---|---|
| Closing the gap: AI agent hype and production reality | Dex Horthy (HumanLayer) | 2026-05-20 | https://www.qodo.ai/podcasts/closing-the-gap-ai-agent-hype-and-production-reality/ |
| Beyond the PR Bottleneck: Scaling Engineering Velocity with AI Governance | Paul Duvall | 2026-07-02 | https://www.qodo.ai/?p=20632 |
| Is AI Making You an Average Engineer? | Liz Fong-Jones (Honeycomb) | 2026-09-30 | https://www.qodo.ai/podcasts/is-ai-making-you-an-average-engineer/ |

All findings below are paraphrased; timestamps are approximate.

## Findings for #8

### 1. Silent drift is reported, but at the architecture level, not as broken domain promises

- Horthy (~00:03:47): his team let agents write code without humans reading it for about five months. The codebase became hard to work in and most of the product was rebuilt, with the core structure re-typed by hand.
- Horthy (~00:06:16): describes a recurring cycle. Teams stop reading code, then after a few months return to guarding stability.
- Horthy (~00:41:48): tests passing is something models can be optimised for. Architectural quality is much harder to check automatically.
- No episode describes a concrete case where an agent broke a specific business rule or invariant (for example "an order cannot be both paid and cancelled") and nobody noticed.

**Reading:** supports the "silent" part of A01 (damage accumulates unseen while CI stays green). Does not yet support the "intended domain rule" part. Still `no direct evidence` for rule-level incidents.

### 2. Review capacity is the bottleneck everyone names

- Duvall (~00:09): faster local coding moves the bottleneck to PR queues.
- Duvall (~00:34): he no longer reviews every line. Confidence comes from policies, automated checks and progressive delivery.
- Friedman (~00:26:06): once PR volume exceeds line-by-line human review, automated checks become necessary. He claims some customers see PR volume double roughly every two months.
- Fong-Jones: Honeycomb went from about 30 to about 70 PRs on a peak weekday. Humans focus on design and fidelity to the spec, bots handle trivia. The org is now deciding which change types need a human at all.
- Horthy (counterpoint, ~00:29:11): the problem is bad PRs, not many PRs. His team spends human attention upstream (a short design doc reviewed before coding) and says this cuts rework sharply.

**Reading:** strong signal that teams are actively deciding *where human attention goes*. This matches the contract-change gate (route humans to changes that touch approved rules) better than the "agents break rules" framing.

### 3. Deterministic checks are preferred over asking a model

- Horthy (~00:09:53): do not ask a model for an overall quality verdict. Ask narrow yes/no questions and compute the result deterministically.
- Duvall (~00:22): uses a non-LLM rule engine run as a hook after generation; the agent then fixes what it flags. Rules live in a central repository and are loaded by context.
- Friedman (~00:22): coding agents do not treat rules as hard constraints, so a separate verifier is needed.
- Fong-Jones: standards are written into agent instruction files; tests must be meaningful (warns against tautological tests); feature flags and production telemetry catch what tests miss.

**Reading:** supports the invariantly design choice that `check` is deterministic and that agents only *propose*. Also warns about tautological tests, which is a risk for agent-generated invariant tests (A02 noise).

### 4. Is the test net enough?

- No guest claims tests/CI alone are enough. Horthy and Fong-Jones both say passing tests or compiling does not prove correctness.
- None of them proposes an explicit registry of approved invariants or a gate on changes to it.

## Competitive notes (A03)

- Qodo Rules System: discovers engineering standards, enforces them in AI code review, and gives managers a view of rule violations across PRs. Overlap with invariantly: "codify senior judgement as rules". Difference: Qodo rules are style/standards checked by an AI reviewer; invariantly rules are domain promises with tests and a human gate on changing them. Add to `benchmarks/2026-12-05-comparable-tools.md`.
- Duvall's central rule repository + post-generation hook is a DIY pattern worth listing as an alternative.

## Impact on decisions

- A01: no new rule-level case. Strengthens the reframing: the pain people describe is *rationed human attention*, and invariantly should be positioned as routing that attention to contract changes.
- A02: add "no tautological tests" to the prompt evaluation criteria for proposed tests.
- A03: add Qodo Rules System and the "central rules + deterministic hook" pattern.

## Candidates for interviews

- Teams that publicly describe deciding which change types skip human review (Honeycomb-style). Ask: which changes do you still always want a human to see, and how do you detect them today?
