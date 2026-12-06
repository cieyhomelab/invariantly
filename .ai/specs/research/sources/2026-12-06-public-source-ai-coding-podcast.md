# Public source: an experienced founder on building software with AI agents (E01-T02, secondary)

- Date reviewed: 2026-12-06
- Tag: `[DOCUMENT]` public podcast; **not an interview conducted for this project**
- Source: bonus episode of the book "The 5" by Tomasz Karwatka, a conversation with Piotr Karwatka (co-founder of several software companies, now building the open-source ERP Open Mercato largely with AI coding agents). Link: https://www.youtube.com/watch?v=N1ozBqw6Ryc.
- Method: one transcript read by the owner with an AI assistant. The interviewer did not ask our questions, so nothing here answers Q02 directly. Timestamps refer to the episode; quotes are paraphrased unless marked.

## What it says about working with AI agents (relevant to A01)

- **Agents lose context and forget agreed conventions.** He keeps tasks small, about the size of one GitHub issue (one screen with its sub-tasks), because with larger ones the agent loses context and starts producing nonsense. Even with small tasks the agent sometimes "forgets" that a different coding convention applied in a part of the code. (51:00–52:20)
- **Current safeguard: written rules up front, then reading and refactoring.** He writes coding standards and architecture guidelines at the start, says the agent follows them fairly well, and refactors when something drifts. (53:16–53:37)
- **The cost sits in review, not in generation.** A CRM module took about 2 days to work and more than a week to reach the quality he wanted. The limit is the developer's own ability to read the code, understand it and order fixes, and fixes to the fixes. He puts the speed-up at about 3×, not 10× or 100×. (53:46–54:53)
- **Reviewing agents is tiring.** Sessions acting as the agent's "trainer and auditor" wear him out after 2–3 hours; the context switching is harder than coding. (56:56–57:34)
- **Spec-driven work does not suit him.** He works task by task with screenshots as the UI reference and does not write specifications first. (49:56–51:45)

Evidence strength for A01 ("agents silently break intended rules often enough to adopt a tool"): **weak to moderate.** It confirms drift from agreed rules and a heavy review burden, but the rules mentioned are coding conventions, not domain promises, and no incident, cost of a broken promise or missed detection is described.

## What it says about open-source products (relevant to scope and adoption, not to A01)

- A project should be a whole product that does one complete job, not a "washer for a screw": a very narrow project is hard to distribute because people first have to hit the exact problem it solves. Projects that need more work before they are usable are not worth recommending. (15:44–17:57)
- It must be easy to run and test, "packaged with batteries"; a visitor decides from the README in about 20 seconds whether it is for them. (18:01–19:36)
- Starting adoption: write about it on social media, talk at relevant conferences or podcasts; find first contributors early, including by asking developer friends, and keep a roadmap with tasks from junior to advanced level. (20:22–22:15)
- A product team can start with two people; one person alone loses motivation. (36:17–37:28)

## Implications for invariantly (owner to decide)

1. **`propose` cannot rely on specs.** For developers who work task by task, the sources of rules are code, coding standards, agent instruction files (AGENTS.md, CLAUDE.md), issues and decisions. This supports R07 and suggests `analyze` should read agent instruction files first.
2. **Coding conventions are a second kind of promise.** The pain described here is drift from conventions. The 0.1 registry targets domain promises; conventions are a possible later category, or a non-goal to state explicitly.
3. **Review burden is the stronger, better-supported pain.** "Which PR changes a promise" is the part of the value that matches this source; the contract-change gate addresses it.
4. **Scope risk: "washer, not screw".** `check` alone may be too narrow to distribute. The full 0.1 story (analyze → propose → check → gate) is closer to a whole product. This is relevant to the D18 narrowing rule.
5. **README test:** can a visitor understand in 20 seconds what invariantly does and run it with one command?
6. **Interview candidate:** the speaker builds an open-source product mostly with agents and fits the first target group. A real interview using the guide would give direct evidence for Q02.
