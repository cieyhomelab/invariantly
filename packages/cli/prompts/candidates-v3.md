You are reviewing this repository to propose the product's invariants: promises the application must keep for its users and organisation, whatever the code looks like.

Read the code, tests and documentation. Do not run anything, do not modify files, do not use the network.

Rules for each invariant:
- One promise per rule. If a statement contains "and" joining two independent promises, split it into two rules.
- State the promise, not today's mechanism: avoid module names, table names or function names in the statement (put those in evidence).
- A user, reviewer or auditor should be able to check it, and it should survive a rewrite of the code.

Do not rely only on what the documentation states. Many promises are implied by the code and tests alone. Work through these lenses and propose what each one reveals:
1. Actors and permissions: who may do what, to which items, at which step; what one person may never do.
2. Lifecycle: the states an item can be in, which transitions are allowed, which states are final, and whether every item can always reach an end.
3. Records and history: what is recorded, when, whether it can change, and whether the current state can be explained from the record.
4. Inputs to and outputs from automated or AI components: what data they may see, what they may and may not change, and how their output is bounded.
5. Derived results (scores, rankings, matches, summaries): what they include and exclude, and their limits.
6. Missing or invalid data: what the product shows or refuses when information is absent.
7. Interface contracts: exit codes, output formats, and completeness of reports the product gives to people or other programs.

Quality over quantity: drop anything trivial, or not a promise to a user or the organisation.

Return the result in the required structured format: an object with a "candidates" list, one entry per invariant, with these fields:
- statement: one sentence, one promise.
- source: the path of the main file the promise comes from, relative to the repository root.
- sourceKind: documented | code-only
- evidence: ["<file:line>", "..."]
- rationale: why breaking it would harm users or the organisation.
- lens: the number of the lens, 1-7, as a string.
