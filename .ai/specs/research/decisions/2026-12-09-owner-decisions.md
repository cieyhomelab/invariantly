# D22 — Step 2 waits for the second-repository A02 test; R1 still gates release

- Date, owner: 2026-12-09, project owner (cieyhomelab maintainer), written answer to Q08 after the `om-discover --refresh` session of 2026-12-09
- Context and the options weighed: #11 gave a D18 "continue" on Pilot A (run 2: claude 79% strict coverage, 8% noise), but prompt v2 was written after seeing run 1's misses on the same repository. Options laid out in the session: build step 2 now; wait for #53 (second-repository blind test); wait for #32 / release gate R1; wait for both. The agent proposed waiting for #53 and keeping R1 as written.
- Decision and why: run #53 (blind A02 on a second repository) before building D15 step 2 (the `claude` runner with `analyze`/`propose`). R1 (#32) still gates release. The owner's answer names #53 as the build gate and R1 as the release gate.
- Consequences, and what would make us revisit it: building step 2 starts after #53 is run and judged under D18; it does not wait for #32. Release of agent-driven features and any public announcement still wait for #32 and Q02. A #53 result below the D18 "continue" band reopens this decision.
- Status: active

## Q09 — Pilot A status (fact, not a decision)

- Owner's answer, 2026-12-09: Pilot A has no `invariants.yaml` and no `check` in its CI as of its commit 00f868e (2026-12-07). The pilot month (D17) starts when the registry and `check` land in its CI.

## A07 — proposals marked against today's code (owner's account)

- Owner's answer, 2026-12-09, for runs 1–2: no proposal was marked `enforced_today: no`; 5 were marked partly. Whether any proposal describes a known bug was not answered (the answer left the placeholder "known bug yes/no" unfilled).
