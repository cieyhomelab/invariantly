# Owner decision on provider terms for the claude runner — 2026-12-10

- Date, owner: 2026-12-10, project owner, written instruction to the fourth `om-discover --refresh` session of 2026-12-10. The owner gave the decision as an instruction; no further questions were asked.
- Input: A05 in `.ai/specs/product-brief.md`, Q3 of the doctor spec (`.ai/specs/2026-12-10-doctor-claude-runner.md`, #67, PR #73), issue #69 (the `claude` runner), and the provider's legal and compliance page, read by the owner on 2026-12-10.

## D31 — the claude runner (#69) may be built

- Decision: the `claude` runner (#69) may be built. It runs the user's installed, unmodified `claude` binary locally as a subprocess and is indifferent to how that binary is authenticated (the user's own subscription sign-in or the user's own API key). invariantly never offers a sign-in, never routes requests on a user's behalf, and never collects, stores or forwards credentials (R02; INV-11, planned).
- Answers, for the runner, Q3 of the doctor spec ("Is invoking the user's subscription-backed CLI from a third-party tool within the provider's terms?"). #69 is no longer blocked by A05.
- Status: active.

## The owner's reading of the provider page

- Page: code.claude.com/docs/en/legal-and-compliance, read by the owner on 2026-12-10.
- The page forbids third-party developers from offering Claude.ai login in their applications, routing requests through plan credentials on behalf of users, and collecting or intermediating credentials. invariantly does none of these.
- The page says developers building products "should use API key authentication", and that it does not prevent "an end user from signing in to the unmodified Claude Code binary with their own Claude subscription".
- The page has no rule for a tool that runs the user's own binary as a subprocess.
- This is the owner's reading, not legal advice. The provider has not confirmed it.

## Consequences — binding on #68, #69 and #70 and on the docs

1. README, website and CLI output must not promise, recommend or advertise subscription use. They say the tool runs the `claude` CLI the user has installed and signed in to, and that the user is responsible for staying within their own agreement with the provider.
2. Default parallelism stays 1–2 agents, and agent commands never run in CI (R02, R03).
3. Nothing in the tool sets, reads or changes the CLI's authentication.

## A05 — accepted risk, owner's reading

- A05 stays an assumption. Status: accepted risk, owner's reading. Importance: high. Re-read the provider's terms before every release (cadence unchanged).
- Evidence: the owner's reading of 2026-12-10, above. Not confirmed by the provider.
- What would change the plan: if the provider's terms change or the provider objects, the subscription path is dropped from the docs and the API-key runner (D16, planned for 0.2) is brought forward.

## Unchanged

- D10, D16 and R02 stand as recorded; they now reference D31.
