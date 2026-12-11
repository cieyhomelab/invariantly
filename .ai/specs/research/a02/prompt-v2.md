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

Quality over quantity: drop anything trivial, purely technical, or not a promise to a user or the organisation.

Output only YAML in this shape, nothing else:

rules:
  - id: P-01
    statement: "<one sentence, one promise>"
    lens: <1-6>
    source: documented | code-only
    evidence: ["<file:line>", "..."]
    rationale: "<why breaking it would harm users or the organisation>"
    enforced_today: yes | partly | no | unknown
