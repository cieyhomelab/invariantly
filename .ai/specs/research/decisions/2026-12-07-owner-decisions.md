# D19–D21 — E02 check and Action decisions; contract change advisory during the pilot; pilot registry after the blind run

- Date, owner: 2026-12-07, project owner (cieyhomelab maintainer)
- Origin: D19 carries the owner decisions OD-01 … OD-07, taken on 2026-12-06 while reviewing the E02 discovery prototype (revisions 001–003) and recorded in #15 and #16 comments and in `.ai/prototypes/discovery/pr-check-contract-change/revision-003/README.md`. That README asked for them to enter the brief through `om-discover --refresh`. D20 was chosen by the owner in the `om-discover --refresh` session of 2026-12-07, from an agent recommendation ("Interim (recommended)"), and this record keeps that origin.
- Status: active

## D19 — E02 decisions (OD-01 … OD-07)

| Id | Decision | Recorded in |
|---|---|---|
| OD-01 | A contract change is advisory in the job for now: it does not fail the job and no label is applied (`contents: read`). Follow-ups: CODEOWNERS for contract paths; an optional `--fail-on-contract-change` flag later. | #16 comment |
| OD-02 | A marker naming an unknown rule is a coverage failure only (exit 1), not a contract-change reason. | #15 comment |
| OD-03 | With an invalid registry, `--base` reports path-based contract-change reasons only. | #15 comment |
| OD-04 | When the job's base ref is missing, the job exits 2 and its summary suggests `fetch-depth: 0` on `actions/checkout`. | #16 comment |
| OD-05 | The `--json` contract-change shape: `contractChange: { changed, reasons: [{ kind, path, ruleId? }] }`, `kind` ∈ `registry`, `contract-path`, `marker-removed`, `skip-added`. | #15 comment |
| OD-06 | `schemaVersion` starts at `1`, in `check --json` and, additively, in `validate --json`. | #15 comment |
| OD-07 | The `fetch-depth: 0` hint appears only in the Action's job summary; locally the CLI says `base ref not found; fetch it first, e.g. git fetch origin main`. | #15 comment |

## D20 — OD-01 is an interim pilot setting

- Context and the options weighed: OD-01 makes a contract change advisory, while the brief's user outcome says a change to a promise always reaches a human. Options: (a) keep that outcome as the 0.1 goal and treat OD-01 as the pilot setting; (b) reword the outcome to "reported visibly on the PR" and move a blocking gate to Later.
- Decision and why: (a). The outcome stays the 0.1 goal. OD-01 holds during the pilot, because gate fatigue (A04) is untested and the pilot month is where gate stops get counted.
- Consequences, and what would make us revisit it: until revisited, a contract change is reported in the job summary but nothing forces a human to look. Revisit after the pilot month (D17, D18), using the A04 count.
- Status: active

## D21 — Pilot A gets its registry after the A02 blind run

- Date, owner: 2026-12-07, project owner, in the `om-discover --refresh` session (choice between options the agent laid out; the agent leaned towards this one).
- Context and the options weighed: starting the pilot (D17) needs an `invariants.yaml` and marked tests in Pilot A. The #11 blind copy must not contain the existing invariant spec, and a new registry would have to be stripped too. Options: registry after #11, before #11, or in parallel on a separate branch.
- Decision and why: after #11. The blind run needs no code and its copy stays simple.
- Consequences, and what would make us revisit it: the pilot month starts later — not before #11 is run and Pilot A's registry and markers exist.
- Status: active

## Recorded as open (not a decision)

- The criterion for judging A01′ from the #32 interviews (which accounts mean continue, reframe again, or narrow 0.1) is left open by the owner, to be decided when #32 is done. Recorded in the brief as Q07.
