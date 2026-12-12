# D32 phase 0 (#108): link measurement of prompt `link-v1`

[DATA] 2026-12-12. Phase 0 of `.ai/specs/2026-12-12-link-tests-to-rules.md` (*Measurement plan*). Numbers approved by the owner on 2026-12-12. Numbers only: the measured repository is referred to as "the first pilot repository", and this note carries no rule texts, no rule ids, no test names, no file paths and no project, company or person names from it.

## Setup
- State: the first pilot repository at the merge commit of the reviewed PR that added its test markers.
- A scratch copy of that commit with every marker removed, and the agent run logs removed.
- Targets: 54 rules, all rules in the registry (with markers stripped, none is covered).
- Baseline: 309 rule-to-test pairs over 54 rules, taken from `check --json` of CLI 0.0.6 on the unstripped commit. All 54 rules are linked in the baseline.

## Run
- One hand run of the user's `claude` CLI with the runner's arguments: read-only tools, no MCP, JSON output with a links schema. Never in CI.
- Prompt: `link-v1` as in the spec, followed by the `Target rules:` line; hash of the fixed text: `ed6861d1ff40`.
- Model: `claude-opus-5-5`.
- Wall-clock 4 min 5 s; 58 turns; 2026-12-12.

## Raw output
- 104 proposed links, covering 53 of 54 rules.
- 0 named a test that does not exist.
- 0 vitest links: every proposed link was a pytest test.

## Verification as the tool would do it

| Drop reason | Links |
|---|---|
| `link-inactive` (tests deselected by the project's pytest configuration) | 16 |
| `link-not-found` | 0 |
| `link-ambiguous` | 0 |
| **Surviving** | **88** |

## Judgement of the 88 surviving links

| Outcome | Links |
|---|---|
| In the baseline (correct) | 78 |
| Not in the baseline, assessed correct | 7 |
| Not in the baseline, counted as wrong | 3 |
| **Total** | **88** |

The 3 counted as wrong are each a test that guards only part of the promise, or a test the reviewed PR had deliberately unlinked. The owner approved this assessment of the 10 non-baseline links.

## Measures

| Measure | Result | Threshold | Verdict |
|---|---|---|---|
| Precision (correct surviving / surviving) | 85 / 88 = 96.6% | ≥ 90% | **PASS** |
| Rule recall (baseline rules with ≥ 1 correct link / baseline rules) | 48 / 54 = 88.9% | ≥ 70% | **PASS** |

- Precision lower bound, if all 10 non-baseline links were wrong: 78 / 88 = 88.6%.
- Rule recall: 46 rules through a baseline link, 2 more through a correct non-baseline link. 6 rules got no surviving link: 5 had only deselected tests proposed, 1 had no proposal.
- Minimum size met: 88 surviving links (≥ 20), 54 rules linked in the baseline (≥ 10).

## Run 2: the built `link` command with the shipped prompt

### Setup
- The same stripped copy of the same repository and commit as run 1, with the same baseline (309 links over 54 rules).
- The owner ran the built `invariantly link --json` from PR #114 at `6a17656`, with his own signed-in `claude` CLI.
- `promptVersion`: `link-v1+d3ec421eddca` (the run 1 text plus one sentence about tests deselected by the default test configuration).
- One run, 3 min 59 s, exit code 0. The only change in the work tree was the new `invariants.links.proposed.yaml`.

### Result
- 100 links proposed, 0 dropped by verification (run 1: 16 of 104 dropped as deselected).
- 53 of 54 rules got at least one link; 1 rule was listed under "no test found".

### Assessment

| Outcome | Links |
|---|---|
| In the baseline (correct) | 88 |
| Not in the baseline, assessed correct | 9 |
| Not in the baseline, counted as wrong (the same three rule/test pairs as in run 1) | 3 |
| **Total** | **100** |

### Measures

| Measure | Result | Threshold | Verdict |
|---|---|---|---|
| Precision (correct / kept links) | 97 / 100 = 97.0% | ≥ 90% | **PASS** |
| Rule recall (baseline rules with ≥ 1 correct link / baseline rules) | 52 / 54 = 96.3% | ≥ 70% | **PASS** |

- Precision lower bound, if all 12 non-baseline links were wrong: 88 / 100 = 88.0%.
- Rule recall: 49 rules through a baseline link, 3 more through a correct non-baseline link. 2 rules got no correct link: 1 had no proposal, 1 had only a link counted as wrong.

### Finding
The sentence added to `link-v1` about tests deselected by the default test configuration removed the whole group of dropped proposals seen in run 1.

### Limits specific to run 2
- One run.
- All 100 links were pytest links, so the vitest identifier form is still unmeasured with a real agent.
- The non-baseline links were assessed with an AI assistant and approved by the owner.

## Limits
- One repository, the owner's own.
- One run, one model.
- The baseline links were made by a coding agent and reviewed in a PR, so this compares two agents, with the owner judging the disagreements.
- The assessment of the non-baseline links was prepared with an AI assistant and approved by the owner.
- Verification was done by hand and approximates the tool (file plus function name).
- The vitest identifier form was not exercised at all.
- The copy keeps tests that were written for specific rules, so the agent could recognise them without their markers; this is slightly optimistic.

## Finding for the design
The only large group of dropped proposals (16 of 104), and the cause of 5 of the 6 uncovered rules, was tests that the project's default pytest selection deselects. The spec proposed a `link-v1` wording change for this before implementation; it was measured in run 2 (see *Run 2: the built `link` command with the shipped prompt* above), where no proposal was dropped.

## Reading
Both thresholds are met and the minimum size is met: phase 0 passes and phase 2 (`invariantly link`) is unblocked under D32.
