# Registry links and `invariantly link`: link tests to rules in `invariants.yaml`, proposed by the user's agent CLI

Extends: .ai/specs/2026-12-11-propose.md
Extends: .ai/specs/2026-12-11-claude-runner.md
Extends: .ai/specs/2026-12-06-check-base-contract-change.md
Extends: .ai/specs/2026-12-06-check-pytest-markers.md

Source: issue #108. Design authority: the owner decision of 2026-12-12 (D32 in `.ai/specs/product-brief.md`), D14, D27, D29, D31, R01–R03, R07, R09, N03, `BACKWARD_COMPATIBILITY.md` §1–§4, `AGENTS.md`, the merged code (`check.ts`, `base.ts`, `runner.ts`, `propose.ts`, `index.ts`; INV-05 to INV-20). Related: #79, #28, #30, #61.

**Status: design only; phase 0 passed on 2026-12-12, phase 2 is unblocked.** The owner answered Q1–Q8 on 2026-12-12 (below). Q9 stays open and is non-blocking. Under D32 and the owner's Q8 answer, the measurement in *Measurement plan* gates phase 2 (the `link` command) only. It was run on 2026-12-12 and passed (precision 96.6%, rule recall 88.9%; `.ai/specs/research/2026-12-12-link-measurement.md`), so phase 2 is unblocked. Phase 1 (registry links in the format and in `check` / `check --base`) may be implemented before the measurement, as its own `contract-change` PR with a maintainer's approval.

## 📝 Owner answers (2026-12-12) and open questions

The owner answered Q1–Q8 on 2026-12-12. Each answer is in the *Owner answer* column, and the design below follows it. Q5 differs from the original recommendation (*`approved` rules only*). Q9 is non-blocking and still open.

| # | Question | Owner answer (recommendation, if still open) | Why it was the owner's call |
|---|---|---|---|
| Q1 | **Format version.** Is the new optional `tests` field an in-place change to format v0 (allowed by `BACKWARD_COMPATIBILITY.md` §1 while the package is 0.0.x, with a maintainer's explicit approval recorded in `docs/format.md`), or format `version: 1` with a new schema file? | **Answered: in place, within v0.** Detail (as recommended): **In place, within v0**, approved explicitly in the implementation PR and recorded in `docs/format.md`. The doc's sentence "every change will bump `version`" and the AGENTS.md rule "bump `version` for any change" are reworded in the same PR to match §1. | §1 treats an optional field as compatible, but `docs/format.md` and `AGENTS.md` promise a bump for *every* change. The two disagree, and only the owner can decide which wins. Either way, CLI ≤ 0.0.6 rejects a registry that uses `tests` (`additionalProperties: false`). |
| Q2 | **Test identifier form.** Should a link be one string (`<file>::<name>`), or an object (`{ file, name: [titles…] }`)? | **Answered: one string `<file>::<name>`.** Detail (as recommended): **One string**: `<file>::<runner name>`. For pytest this is the pytest node id (`tests/test_a.py::TestA::test_b`). For vitest it is the file, `::`, then the suite and test titles joined by ` > ` (see *Format*). | It sets a registry field that will be hard to change later, and #79 will match report entries against it. |
| Q3 | **Exit code for a broken link.** Should a link to a test that does not exist (`link-not-found`) or that matches more than one test (`link-ambiguous`) make `check` exit `1`? | **Answered: exit 1, with INV-07/INV-08 reworded with a maintainer's approval.** Detail (as recommended): **Exit 1**, with INV-07 and INV-08 reworded with a maintainer's approval. The condition can only arise in a registry that uses the new field, so no existing invocation changes its result. | §2 lists "reusing `1`/`2` for a new condition" as breaking. The recommendation reads a broken link as one more case of "check failed". The owner may prefer to treat it as breaking and follow §2's minor-bump path. |
| Q4 | **`check --base` and a changed linked test.** When the body of a registry-linked test changes, should `--base` report it (for example a new reason `linked-test-changed`)? | **Answered: not now; decide together with #30.** Detail (as recommended): **Not in the first cut.** Decide it together with #30 (the same question for marker tests), so that markers and links behave the same. | The brief asks for this to be left open, and it is the same direction call as #30. |
| Q5 | **Which rules `link` targets.** Only `approved` rules with no active coverage? All rules with no active coverage? Every rule, adding links to covered rules too? | **Answered: all uncovered rules**, whatever their `status` (`approved`, `proposed`, `to-confirm`), with no active marker or registry link. Covered rules are listed as skipped. No `--all` flag. (Recommended was `approved` only.) | D32 says "after the registry has been reviewed". Whether `proposed` and `to-confirm` rules count as reviewed is a product call. |
| Q6 | **Draft file.** Is it called `invariants.links.proposed.yaml`, created at the work-tree root only when nothing exists there and never overwritten (as INV-19 does for `propose`)? | **Answered: yes to both** (that name, exclusive create; exit 0 for a valid empty result). Detail (as recommended): **Yes**, with the shape under *The draft file*. A run in which the agent succeeds but no link survives verification (or the agent, as told, returns none) writes **no file and exits `0`**, ending with `No test found for: …`. Unlike `propose`'s exit `1`, this is not treated as a failure, because the prompt asks the agent to stay silent when unsure. | The name and shape become a §4 surface. Exit `0` for an empty but valid result departs from `propose`. |
| Q7 | **Measurement thresholds and what a failure means.** Do you confirm (a) at least 90% of proposed links are correct and (b) at least 70% of the rules linked in the baseline get at least one correct link? Which count is the denominator for (a)? What happens on a fail? | **Answered: confirmed as proposed** (thresholds, denominator, minimum size, fail path). Detail (as recommended): Confirm (a) and (b). For (a), count **links that survive the tool's verification** (what the user would see), and report the raw count too. **On a fail:** one prompt revision (`link-v2`), one re-run, then the owner decides. This mirrors D18. **Minimum size:** with fewer than 20 surviving links or fewer than 10 rules linked in the baseline, the result is reported as informative and the owner decides. Below that size one link moves precision by more than 5 points. | These are the owner's thresholds (D32). The fail path and the minimum size are new. |
| Q8 | **One spec or two, and what the gate covers.** Registry links (format + `check`) work without `link`: a user could write links by hand. Should this be split into two specs? Does D32's measurement gate also block the registry-link part? | **Answered: one spec, two phases; the measurement gate blocks phase 2 (the `link` command) only.** Phase 1 (registry links in the format and in `check` / `check --base`) may be implemented before the measurement, as its own `contract-change` PR with a maintainer's approval. (Recommended was: the gate blocks both.) Two implementation PRs: registry links first, then `link`. Phase 1 stands on its own: it is useful with hand-written links even if phase 2 is later dropped. | The two parts can ship independently (the spec-writing cohesion test). D32 only says "implementation starts only after the measurement passes". |
| Q9 | *Non-blocking.* Tests with a non-literal title (`it.each` with `%s` or `$name`, template literals, a title in a variable). | Such a test can be linked only by its title as written in the source (the `.each` template itself). A test whose title is not a string literal cannot be linked: `check` reports `link-not-found`, and `link` drops the proposal with a warning. Matching against expanded runner names belongs to #79. | Narrow and reversible. Listed so the owner can widen it. |

## 📝 TLDR

A solo builder (D29) who has approved a registry with `propose` then has to mark a test for every rule by hand before `check` turns green. D32 names this the weakest step of adoption. This spec proposes two things. (1) An optional per-rule `tests` list in `invariants.yaml`, so that a link can live next to the rule instead of as a marker in the test file. `check` counts a registry link exactly as it counts a marker: only when the test exists and is active. A link to a test that does not exist is an error with its own code. (2) `invariantly link [dir] [--json]`, which asks the user's agent CLI, read-only, to propose links for the rules that have no coverage. invariantly itself checks every proposed link against its own test scan. The result goes only to a draft file the owner reviews and copies by hand. The `link` command is not built until the hand-run measurement below passes; registry links (phase 1) may be built before it (Q8).

## 📝 Problem Statement

- After `propose` (#70) a registry has dozens of rules (57 proposed at the first real use, D25) and `check` fails for every one of them until a test carries its id. The owner records hand-linking as the weakest step of adoption (D32).
- Adding a marker means editing a test's title or adding a decorator. That is a change to test files, which a user may not want to make for every rule, and which an agent must never make on its own (R01, N03).
- An agent can find candidate tests quickly, but a wrong link creates **false coverage**: `check` turns green for a rule that no test guards. That is worse than a red rule (D27, A08). The design must therefore make wrong links rare (prompt), visible (draft with reasons, owner review) and checked by the tool (existence and activity).
- Evidence limits: the need is the owner's judgement (D32). Nobody has measured how well an agent links tests to rules. The measurement plan exists to measure it before anything is built.

## 📝 Proposed Solution

### Format

A new optional rule field, `tests`: a list of unique, non-empty strings. Each string is one **test identifier**.

```yaml
rules:
  - id: INV-03
    statement: Validation only reads the registry; it never writes, moves or deletes any file.
    source: README
    rationale: …
    status: approved
    tests:
      - "packages/cli/test/validate.test.ts::validateFile > never writes to disk"
      - "tests/test_registry.py::TestValidate::test_read_only"
```

**Test identifier** (Q2): `<file>::<name>`.

- `<file>` is the path relative to the registry's directory, with `/` separators. This is the same form as `links[].file` in `check --json` today. It has no leading `./`, no `..` segment and is not absolute.
- **pytest:** `<name>` is the node path that `check` already reports in `links[].test` (`Class::Nested::test_name`, or `test_name`). The whole identifier is pytest's node id, so `pytest "<identifier>"` runs exactly that test. In pytest's JUnit XML the same test appears as `classname="tests.test_registry.TestValidate" name="test_read_only"`, and #79 can map one form to the other deterministically. A parametrised test is linked by its function (`test_x`, not `test_x[1]`); every case of it counts as that test.
- **pytest caveat:** the identifier is relative to the registry's directory. `pytest "<identifier>"` runs that test only when pytest's rootdir is the same directory, which is the usual layout. Otherwise #79 maps the identifier through the rootdir.
- **vitest:** `<name>` is the titles of the enclosing `describe` calls and the test, outermost first, joined by ` > ` (space, `>`, space). This is the form vitest uses for a task's full name and in its JUnit reporter's `name`. The vitest JSON reporter gives the same titles as `ancestorTitles` plus `title`. Titles are taken as written: a title that contains ` > ` is allowed. Ambiguity is detected, not guessed: if two discovered tests give the same identifier, a link to it is `link-ambiguous`.
- **Only tests are linkable.** An identifier naming a vitest `describe` or a pytest class gives `link-not-found` with the message `names a suite, not a test`.
- **New scanner work:** today `check`'s vitest scanner records only a test's own title (`links[].test`) and inherits only the markers and activity of enclosing suites, not their titles. Phase 1 adds the suite title chain to the scan. `links[].test` keeps its current meaning for compatibility, and the full identifier goes into a new field (see `--json`).
- **Matching** is exact string equality against the identifiers `check` builds from its own scan, after Unicode NFC on both sides. There is no case folding, no whitespace collapsing and no prefix match.
- **Stability:** the identifier changes when the file is moved or renamed, or when a suite or test title changes. That is intended. A link is a claim about one specific test, and a renamed test must be looked at again (see *`check --base`*). Line numbers are deliberately not part of the identifier.

**Schema** (`schema/invariants.v0.schema.json`, implementation PR): in `$defs.rule.properties`, add `"tests": { "type": "array", "items": { "type": "string", "minLength": 1, "pattern": "<regex>" }, "uniqueItems": true }`. The regex rejects a leading `/`, `./` or `../`, a drive letter (`C:`), a backslash and a `..` segment, and requires `::` followed by a non-empty name. Ajv uses JavaScript regex semantics, so the exact regex is fixed with tests in the implementation PR. The rule keeps `additionalProperties: false`. `validate` checks only the shape. Whether a test exists is `check`'s job, because `validate` stays file-system free (INV-03).

**Version and compatibility** (Q1). Under `BACKWARD_COMPATIBILITY.md` §1, adding an optional field is *compatible*. Every v0 registry valid today stays valid and means the same. The owner chose the in-place path (Q1, 2026-12-12). The implementation PR must still do three things:

1. `docs/format.md` says "every change will bump `version`", and AGENTS.md says "bump `version` for any change". §1 also says: "While the package is 0.0.x, a maintainer may approve a v0 change in place instead of a new version; the PR must say so explicitly, and `docs/format.md` must record it." The implementation PR states that the maintainer approves the in-place change, records it in `docs/format.md`, and rewords the two sentences.
2. **Forward compatibility:** a CLI or Action pinned to ≤ 0.0.6 reports a registry that uses `tests` as invalid (exit 1, an `additionalProperties` message). `docs/format.md` states the minimum CLI version for `tests`. A `version: 1` would fail on those CLIs too, only with a different message.
3. The schema and `docs/format.md` change together (AGENTS.md rule 6), as a `contract-change` PR.

### `check` behaviour

A rule is **covered** when at least one **active** test is linked to it by a marker **or** by a registry link (D32).

**Resolving a registry link.** `check` already walks the test set once (discovery, pytest configuration, lexical faults). For each scanned file it now also builds the identifier of every test it found, active or not, from the same scan. Each `tests` entry of each rule then resolves as follows. No file named by a link is ever opened outside that walk.

| Situation | Result | Coverage |
|---|---|---|
| exactly one scanned test has the identifier, and it is active | link resolved | yes |
| exactly one scanned test has it, but the test is inactive (skip, todo, `xfail`, skipped suite, deselected by `-m`, `.skipIf(true)` …) | link resolved, inactive | no; the rule is `untested` with `skipped: true`, as for a skipped marker |
| the file is not in the scanned set (outside `testpaths`, under `norecursedirs`, `venv`, `node_modules`, a dot-directory …), or Python coverage is withheld (unsupported `-m`) | warning `link-outside-test-set` | no |
| the file is scanned but has a lexical fault | the existing `lexical-fault` warning | no |
| no scanned test has the identifier, and the file is not excluded (it is absent, or present without such a test) | **error `link-not-found`** | no |
| more than one scanned test has the identifier | **error `link-ambiguous`** | no |

**Telling "excluded" from "not found" without opening anything:** the `<file>` part is tested against the walk's own exclusion predicates, as a pure function of the path string: the test-file name patterns, skipped directories, the `venv`/`site-packages` rule, and the pytest `testpaths`, `python_files` and `norecursedirs` already read. If a predicate excludes the path, the result is `link-outside-test-set`. If not, and the walk did not produce the identifier, the result is `link-not-found`. No `stat` is needed.

This is exactly the activity rule markers use: one source of truth, `check.ts`'s scanner. #28 (vitest `include`/`exclude`) will narrow the scanned set for markers and links alike once it lands.

**Exit codes** (Q3; INV-08 reworded): `0` when the registry is valid, every rule is covered, every marker names an existing rule **and no link problem exists**. `1` when any of these fails. `2` is unchanged. A `link-outside-test-set` warning never changes the exit code by itself, but the rule it leaves uncovered does.

**`--json`** (`schemaVersion` stays `1`; every addition is optional and compatible under §3):

- `links[]` gains two optional fields on every entry: `via` (`"marker"` or `"registry"`) and `ref` (the full test identifier, `<file>::<name>`). Registry links appear here with `file`, `test`, `line` (of the resolved test), `active`, `via` and `ref`. `test` keeps its current meaning for every entry: the pytest node path, or the vitest test's own title. Existing entries are unchanged apart from the two new fields.
- New `linkProblems[]`: `{ code, id, path, test }`. `code` is `link-not-found` or `link-ambiguous`, an open enum. `path` is the JSON-pointer location of the entry (`/rules/2/tests/0`), and `test` is the identifier as written. It is always present, and empty when the registry is invalid.
- `warnings[].code` gains `link-outside-test-set` (an open enum, compatible).
- `untested[]` keeps its meaning: a rule with neither an active marker nor an active registry link.

**Human output:** one line per problem, e.g. `✖ INV-03: linked test not found: packages/cli/test/validate.test.ts::validateFile > never writes`. The summary line counts link problems next to untested rules and unknown markers.

**The GitHub Action** needs no change. It renders `check --json` and maps exit `1` to a failed job (INV-10). `linkProblems` is shown in the job summary only after an optional renderer update, which is a separate, compatible change (§7).

### `check --base`

New open-enum `contractChange.reasons[].kind` values. Each is advisory and never changes the exit code (INV-09):

- **`link-removed`**: a `tests` entry of a rule at the merge base is missing from that rule at `HEAD`. This includes an entry rewritten after a rename: the old identifier is reported as removed, and the new one is a registry addition that is not reported on its own. Since `invariants.yaml` is a contract path, the change is also visible through `contract-path`.
- **`linked-test-removed`**: an entry that is unchanged in the registry resolved at the base but gives `link-not-found` at `HEAD`. The test was removed or renamed without updating the link. `check` at `HEAD` also fails with exit 1, so this reason explains *why* in the contract-change report.
- **`skip-added`** (existing kind) now also covers a registry-linked test that was active at the base and is inactive at `HEAD`.
- **A moved test:** markers keep their coverage when a test moves between files and are not reported. A registry link does not: a move changes the identifier, so the link must be edited and `link-removed` is reported. This difference is documented in `docs/format.md`.
- **A changed body of a linked test** is not reported in the first cut (Q4, see #30).
- **Mechanics:** `base.ts` compares marker counts per (path, id) today. For links it compares the **set of (rule id, identifier) pairs** in the base and `HEAD` registries (`link-removed`). It then resolves the unchanged pairs against both scans (`linked-test-removed`, `skip-added`). Both scans already exist for markers.

### `invariantly link [dir] [--json]`

A thin command over the merged runner, shaped like `propose`. **Checks run in this order**; a failing check stops the command and nothing after it runs:

1. **Usage** (`index.ts`). At most one positional and `--json`. A second positional, `--base` or an unknown flag exits `2`. `./link.js` is loaded lazily (INV-06).
2. **CI.** If `isCi(env.CI)`, exit `2` with nothing stat'ed, read or started (INV-12, R02, R03).
3. **Directory and repository**, as in `propose` (`stat`, `openRepo`, "nothing to analyse").
4. **Draft absent.** `lstat(<root>/invariants.links.proposed.yaml)`. Any entry exits `2` without being opened or followed (Q6).
5. **Root writable**, advisory, as in `propose`.
6. **Registry valid.** `<root>/invariants.yaml` is read once and passed to `validateText`. A missing file exits `2` (`no invariants.yaml: run invariantly propose and approve a registry first`). An unreadable or invalid file exits `2` and points to `invariantly validate`. **`link` runs only with a valid registry.**
7. **Coverage.** Run `check`'s scan in process (read-only, no network: INV-05, INV-06) to get the current coverage and the set of identifiers of all active scanned tests. **Targets** (Q5, owner answer): every rule, in any `status`, with no active marker and no active registry link. If there is no target, print `nothing to link: every rule already has an active test`, exit `0`, and start no agent and write no file.
8. **Prompt.** The fixed bytes of `packages/cli/prompts/link-v1.md`, then one line built by invariantly: `Target rules: INV-03, INV-07, …`. Ids are pattern-checked by the schema (`^INV-[0-9]{2,}$`), so no repository free text enters the instruction channel. `promptVersion` is `link-v1+<12 hex of the fixed file>`. The target line is not hashed: it is data, and is reported in `--json` as `targets`.
9. **Notice** (stderr): the `propose` notice with `link` in line 1 and, in line 4, `Afterwards only invariants.links.proposed.yaml is created.` Lines 2–3 stay word for word (INV-15).
10. **Run.** `runAgents([{ prompt, schema: LINKS_SCHEMA }], { cwd: root })`: one job, one agent, no retry, the same read-only tools and timeout. **Runner change (contract path), larger than one constant:** today `RUN_ARGS` embeds `CANDIDATES_SCHEMA`, `AgentJob` has only `prompt`, and `runOne` validates `structured_output` with `isAgentOutput` and returns `candidates`. Phase 2 makes the output kind a closed choice on the job (`"candidates" | "links"`). Each kind has its own frozen argument list (`RUN_ARGS`, kept unchanged and exported, and a new `RUN_ARGS_LINKS` that differs only in the `--json-schema` value), its own validator, and a typed result. `analyze`/`propose` keep the default kind, so their boundary tests that assert `argv` equals `[...RUN_ARGS]` stay unchanged. The `[INV-11]` runner test ("exactly RUN_ARGS") gains a `links` case asserting exactly `RUN_ARGS_LINKS`. The tools, flags, environment, timeout and failure mapping do not change, and INV-11, INV-13, INV-14 and INV-16 keep their statements. A failure maps through `describeFailure`/`exitCodeFor` exactly as in `propose`.
11. **Verify every proposed link (the tool, not the agent).** Agent output shape: `{ links: [ { id, test, reason } ] }`. Each entry is checked in this order. The first failing check drops it with a warning (`⚠ <code>: link <n>: …; dropped`):
    - `link-unknown-rule`: `id` is not in the registry;
    - `link-not-target`: `id` is a rule that is not a target (it is already covered);
    - `link-not-found`: `test`, after NFC, is not exactly one identifier in the scanned set. The lookup is a set membership test on identifiers invariantly built itself, so **no path named by the agent is ever opened** (as INV-17 and INV-19 require);
    - `link-inactive`: the identifier belongs to an inactive test, or to a file outside the test set;
    - `link-ambiguous`: the identifier belongs to more than one scanned test;
    - `reason-missing` / `reason-too-long`: after the `cleanValue()` cleaning `propose` uses, the reason is empty or longer than 300 characters. The reason must be one sentence; the prompt asks for it, and the tool enforces only emptiness and length;
    - `link-repeated`: the same (`id`, `test`) pair appeared earlier in the output.
12. **Build and validate** the draft in memory (shape below), parse it back and compare it, as in `propose` step 11.
13. **Write** `invariants.links.proposed.yaml` with `O_CREAT | O_EXCL | O_NOFOLLOW`, as in `propose` Q10, including the clean-up of a file it created when the write fails.
14. **Report.** Human stdout lists, per target rule in registry order, the kept links with their reasons. It **ends with** `No test found for: INV-07, INV-11` (the targets with no kept link) or `No test found for: none`. `--json`: one stderr line naming the file, and on stdout `{ "schemaVersion": 1, "promptVersion", "targets": [ids], "links": [ { "id", "test", "reason" } ], "noTestFound": [ids], "skipped": [ { "id", "why": "covered" } ], "warnings": [strings] }`.

**Rules that already have links or markers** (Q5): they are not targets, whatever their status, and are listed under `skipped` as `covered`. A proposal for them is dropped as `link-not-target`. An existing link in the registry is never repeated, changed or removed by `link`. A rule whose only link is broken (`link-not-found`) is *not* covered, so it **is** a target. The draft then proposes a replacement, and the owner removes the broken entry by hand.

**Exit codes of `link`** (a new command; §2 allows new codes only for genuinely new conditions, and none are needed):

| Code | Meaning |
|---|---|
| `0` | a draft with at least one link was written; or the agent's valid output left no link after verification (no file, and the output ends with `No test found for: …`, Q6); or there was no target (no agent started, no file) |
| `1` | the agent ran but its output was not valid JSON for the link schema, was missing, or used a refused tool. No file is written |
| `2` | usage error; CI set; directory or repository error; an existing draft; root not writable; `invariants.yaml` missing, unreadable or invalid; prompt file missing; runner environment error or timeout; write failed (own file removed) |

On every failure (exit 1 or 2) stdout is empty. The §2 table in `BACKWARD_COMPATIBILITY.md` gains a `link` column in phase 2.

**What `link` never does** (new rule, see *Proposed rules*): it never writes `invariants.yaml`, a test file or any other file except its own draft. It never edits a test, never runs a test or repository code, and never opens a path named in the agent's output.

### The draft file

```yaml
# Draft test links written by `invariantly link`, prompt link-v1+0a1b2c3d4e5f.
# This is not a registry. invariantly checked that each test exists and is active; it did not check
# that the test fails when the rule is broken. Keep a link only if you agree with its reason.
# Copy the links you accept into the rule's `tests:` list in invariants.yaml, then run `invariantly check`.
links:
  - id: INV-03
    tests:
      - test: "packages/cli/test/validate.test.ts::validateFile > never writes to disk"
        reason: "It runs validateFile on a fixture and asserts the directory is byte-identical afterwards."
no_test_found: [INV-07, INV-11]
```

- Top-level keys in this order: `links`, `no_test_found`. Per link: `test`, `reason`. Comments are fixed text written by invariantly. Agent text reaches the file only as YAML scalars (`reason`, cleaned).
- `validate` and `check` never read the draft. The owner copies accepted entries, not the reasons, into `invariants.yaml` by hand (R01).

### The prompt (`link-v1`, new and versioned)

Full text of `packages/cli/prompts/link-v1.md` (file ends with one newline; invariantly appends the `Target rules:` line):

````text
You link existing tests to the rules of this repository's invariants registry. Read the file invariants.yaml at the repository root and the repository's test files. Use only the tools you have; do not change anything.

For each rule listed on the "Target rules" line at the end, find tests that already exist and that would fail if that rule were broken. Return at most a few links per rule, best first.

A wrong link is worse than no link. A wrong link makes a rule look guarded when nothing guards it; a missing link only leaves the rule visibly unguarded. When you are not sure, return no link for that rule.

A test in the same area is not proof. A test of the same file, module, command or feature does not guard a rule unless its assertions check the promise the rule states. Do not link a test because of its name, its file name, or because it calls the same code. Link it only if you have read its body and its assertions would fail when the promise is broken.

Do not link a test that is skipped, marked todo, expected to fail, or has no assertions.

Identify each test exactly:
- pytest: the path of the file relative to the repository root, then "::", then the node path, for example tests/test_api.py::TestOrders::test_rejects_negative_amount. For a parametrised test, give the function without parameters.
- vitest or jest: the path of the file relative to the repository root, then "::", then the titles of the enclosing describe blocks and of the test, outermost first, joined by " > ", for example src/orders.test.ts::orders > rejects a negative amount. Copy the titles exactly as written in the source.

For each link give one sentence saying which assertion checks which part of the promise.

Return only the JSON your output format asks for. Rules for which you found no test you are sure of: leave them out.
````

The tool, not the prompt, enforces existence, activity and uniqueness (step 11). The prompt's job is to keep precision high. Its effect was measured once in phase 0 (2026-12-12, hash `ed6861d1ff40`: precision 96.6%, rule recall 88.9%; `.ai/specs/research/2026-12-12-link-measurement.md`).

**Proposed wording change before implementation (unmeasured).** In phase 0 the only large group of dropped proposals (16 of 104), and the cause of 5 of the 6 uncovered rules, was tests deselected by the project's default pytest selection. Before phase 2 ships `link-v1`, the prompt should tell the agent that tests deselected by the project's default test configuration (for example a pytest `-m` expression in `addopts`) do not count, and that it should prefer a test in the default selection. This change is **unmeasured**: it was not part of the measured text, it changes the fixed bytes and therefore the hash, and its effect on precision and recall is unknown.

## 📝 Measurement plan (gate before implementing `link`, D32, Q8)

**Goal:** before any code, find out whether an agent with `link-v1` proposes links accurately enough to be worth a command.

**Setup (by hand, no invariantly code):**

1. **State.** In the first pilot repository, take the merge commit of the reviewed PR that added its test markers, so that every test the baseline names exists. Make a scratch copy and **strip every marker**: remove `[INV-NN]` from vitest/jest titles, and remove `@pytest.mark.invariant(…)` decorators and `pytestmark` invariant entries. Delete `.git` and any document that maps rules to tests from the copy, so the agent cannot find the answer.
2. **Baseline.** The rule → test pairs that the reviewed PR added (its markers), written as identifiers in the *Format* above, **computed from the stripped titles**: the title with `[INV-NN]` removed and surrounding spaces trimmed, exactly as the agent sees it. "Rules linked in the baseline" means the rules with at least one such pair. **Targets** are all rules in the registry at that commit (Q5: every uncovered rule; with markers stripped, none is covered).
3. **Run.** In the copy, run the installed `claude` CLI once by hand, with the same arguments the runner uses (`--tools Read,Grep,Glob`, `--disallowedTools mcp__*`, `--permission-mode dontAsk`, `--strict-mcp-config`, JSON output with the link schema), stdin = `link-v1.md` + `Target rules:` with every rule in the registry. Never in CI (R03).
4. **Verify by hand as the tool would** (step 11): drop links whose test does not exist, is inactive or is ambiguous, and record the counts per drop reason.
5. **Judge.** A surviving link that is in the baseline is **correct**. A surviving link that is **not** in the baseline is **judged by the owner**: correct if the test's assertions would fail when the rule is broken, wrong otherwise. The owner also records a baseline pair they now consider wrong; such a pair does not count against the agent.

**Measures:**

- **Precision** = correct surviving links / all surviving links. Threshold (Q7, confirmed): **≥ 90%**.
- **Rule recall** = rules linked in the baseline that got ≥ 1 correct link / rules linked in the baseline. Threshold (Q7, confirmed): **≥ 70%**.
- Also reported: the raw proposal count and precision before verification, drops per reason, owner-judged non-baseline links (correct / wrong), the number of target rules, baseline pairs, model, `promptVersion` hash, date, wall-clock time.

**Pass:** both thresholds are met in the run. **Minimum size** (Q7): below 20 surviving links or 10 rules linked in the baseline, the result is informative only and the owner decides. **Fail** (Q7, confirmed): one prompt revision as `link-v2`, one re-run, then the owner decides whether to continue, narrow the command or drop it.

**Recorded where and how:** `.ai/specs/research/<date>-link-measurement.md` in this repository, plus a line on the D32 row. **Numbers only**: no rule text, no test name, no file path, no project, company or person name. The pilot is referred to as "the first pilot repository".

**Limits stated up front:** one repository, which is the owner's own; the copy is not the original history, so the agent could recognise a test written for a rule even without its marker (a slightly optimistic setup); the baseline links were added by a coding agent and reviewed in a PR, not written by the owner by hand, so the measurement compares one agent's links with another's, with the owner judging the disagreements (links in only one of the two sets); the reviewed baseline can miss valid links or contain wrong ones; one run, one model; the owner who judges also reviewed the baseline.

## 📝 Delta

### Capability: registry-links

#### ADDED Requirement: Optional `tests` list per rule
The system SHALL accept an optional `tests` list of unique test identifiers (`<file>::<name>`) on a rule, and `validate` SHALL check only its shape.

##### Scenario: Valid list
- WHEN a rule has `tests: ["a.test.ts::suite > case"]`
- THEN `validate` exits `0`

##### Scenario: Bad entry
- WHEN a `tests` entry is empty, has no `::`, or is repeated
- THEN `validate` exits `1` and names `/rules/<i>/tests/<j>` (or `/rules/<i>/tests` for a repeat)

#### ADDED Requirement: Registry links count like markers
The system SHALL count a rule as covered when at least one active test is linked to it by a marker or by a registry link, using the same activity rules for both.

##### Scenario: Linked active test, no marker
- WHEN a rule has no marker but a `tests` entry naming an active scanned test
- THEN `check` reports the rule covered, lists the link with `via: "registry"`, and exits `0` if nothing else fails

##### Scenario: Linked skipped test
- WHEN the only linked test is skipped or deselected
- THEN the rule is in `untested` with `skipped: true` and `check` exits `1`

##### Scenario: Linked test outside the test set
- WHEN the linked file is excluded by discovery or pytest configuration
- THEN a `link-outside-test-set` warning is reported and the link gives no coverage

#### ADDED Requirement: Broken links are errors
The system SHALL report a link whose identifier matches no scanned test as `link-not-found`, and one that matches several as `link-ambiguous`, in `linkProblems[]`, and SHALL exit `1`.

##### Scenario: Renamed test
- WHEN a linked vitest test's title changes and the registry is not updated
- THEN `check` reports `link-not-found` for that entry and exits `1`

### Capability: check-contract-change

#### MODIFIED Requirement: Contract-change report against a base ref
The system SHALL report, without changing the exit code, every reason it reports today, plus `link-removed` for a registry link removed since the merge base, `linked-test-removed` for an unchanged link whose test no longer resolves, and `skip-added` for a registry-linked test that became inactive.

##### Scenario: Linked test deleted
- WHEN a PR deletes a test that a registry link names, and leaves the link
- THEN `check --base` reports `linked-test-removed` with the rule id, and `check` exits `1` because of `link-not-found`

Frozen by: `packages/cli/test/base.test.ts`

### Capability: link

#### ADDED Requirement: Proposes verified links to a draft only
The system SHALL, given a valid registry outside CI, run one read-only agent with `link-v1`, keep only proposed links whose test exists, is unique and is active in its own scan, and write them with reasons only to a newly created `invariants.links.proposed.yaml`, ending its output with the rules for which no test was found.

##### Scenario: Wrong proposal dropped
- WHEN the agent proposes a test that does not exist
- THEN the link is dropped with a `link-not-found` warning and does not appear in the draft

##### Scenario: Everything covered
- WHEN every rule already has an active test
- THEN `link` prints that there is nothing to link, starts no agent, writes no file and exits `0`

##### Scenario: In CI
- WHEN `CI` is set
- THEN `link` exits `2` and starts nothing

## 📝 Architecture

```mermaid
flowchart LR
  R[invariants.yaml<br/>existing + new tests field] --> C[check.ts scan<br/>existing, + identifiers]
  C --> K[check / check --base<br/>existing, + linkProblems, new reasons]
  C --> L[link.ts<br/>new]
  P[prompts/link-v1.md<br/>new] --> L
  L --> RU[runner.ts<br/>existing, + second frozen RUN_ARGS]
  RU --> A[(user's claude CLI<br/>read-only)]
  L --> D[invariants.links.proposed.yaml<br/>new, draft only]
```

Takeaway: one scanner decides whether a test exists and is active, for markers, registry links and `link`'s verification alike. The agent only proposes, and its output can reach only the draft file.

- **Contract paths touched by the implementation** (not by this spec PR): `schema/**`, `invariants.yaml`, `packages/cli/src/check.ts`, `base.ts`, `runner.ts`, plus the new `link.ts`, which joins `contract_paths`. Also changed: `docs/format.md`, `README.md`, `BACKWARD_COMPATIBILITY.md` §1–§4, `index.ts`, and the new `prompts/link-v1.md`.
- `propose` is unchanged (non-goal).

## 📝 Edge Cases & Failure Scenarios

- **Same test linked by marker and registry:** it counts once. Both sources appear in `links[]`, one entry each with its own `via`.
- **Marker for rule A, registry link for rule B, same test:** both rules are covered. A test may guard several rules, as with markers today.
- **`tests` on a rule whose id is later retired:** the rule is deleted with its links. Nothing dangles, because links live inside the rule.
- **Windows-style path in an identifier** (`a\b.test.ts::x`): it never matches (`/` separators only) and gives `link-not-found`. The docs say so.
- **Huge agent output:** bounded by the runner's existing `MAX_STDOUT_BYTES` and schema validation (INV-13, INV-16).
- **The agent proposes a link for a rule not on the target line:** dropped as `link-not-target`.
- **Draft appears during the run:** `EEXIST` gives exit `2`, nothing is written (as in `propose`).

## 📝 Risks & Impact Review

- **False coverage from a wrong link (highest risk).** A link that passes the tool's existence and activity checks but does not guard the rule turns `check` green for an unguarded promise (D27). Mitigations: the prompt's precision instruction; the tool's verification; a one-sentence reason per link; owner review of a draft that is never applied automatically; the ≥ 90% precision gate before building. **Residual risk:** after the owner copies a link, nothing re-checks the reason. Proving that a test fails on a violation is R09 (verify), a non-goal here.
- **The vitest identifier form is unmeasured.** The phase 0 measurement produced only pytest links (0 vitest links), so neither the agent's ability to write the ` > `-joined vitest identifier nor its precision on vitest tests was exercised. Phase 0's result covers pytest only.
- **Link breakage on rename.** A renamed or moved test breaks its registry link (`link-not-found`, exit 1). That is loud, not silent. `check --base` explains it (`linked-test-removed`), and `link` proposes a replacement. Markers do not have this cost, which is a reason to keep both forms.
- **No visible label at the test.** With a registry link, a reader of the test file cannot see that the test guards a rule, so someone may weaken or delete it unknowingly. Deletion and skips are still caught (`link-not-found`, `skip-added`). A weakened body is not caught (Q4, #30). The docs recommend markers where test files may be edited, and registry links where they should not be.
- **Older CLIs reject the new field** (Q1). An adopter pinned to an older Action SHA gets exit 1 after adding `tests`. Documented with the minimum version.
- **Exit-code reading** (Q3) and **`--json` additions:** compatible under §3; exit 1 for a broken link needs the owner's reading of §2.
- **Provider terms (D31):** `link` reuses the runner unchanged in behaviour: user-installed CLI, one agent, no retry, never in CI, no credential access (INV-11 to INV-16). Its notice and docs make no subscription promise (INV-15).

## 📝 Decisions in play

- **Relies on:** D32 (new, 2026-12-12), D14/R01 (no automatic registry change: draft only), R02/R03/D31 (runner, never in CI), R07 (`link` also targets `proposed` and `to-confirm` rules (Q5); a link does not change a rule's status, and a `to-confirm` rule may describe a bug, so its linked test may encode that bug), D27/R09 (linked ≠ verified: unchanged), N03 (no automatic repair: `link` never edits tests), D29 (solo builders).
- **Proposes to supersede:** nothing. Q1 asks the owner to reconcile `docs/format.md`/AGENTS.md wording with `BACKWARD_COMPATIBILITY.md` §1; that is a maintainer decision, not a brief row.

## 📝 Proposed rules (Ask First, in the implementation PRs; next unused ids, re-check before committing)

- **INV-21** (in the style of INV-19): "`invariantly link` creates no file but invariants.links.proposed.yaml at the work-tree root, creates it only when nothing exists at that path and only from a draft in which every link names one existing, active test found by invariantly's own scan, changes no other file (invariants.yaml, every test file and every contract path included), deletes no file except a draft it created in the same run when writing it failed, and never opens a path named in the agent's output."
- **INV-22** (in the style of INV-20): "`invariantly link` exits 0 after writing a draft with at least one verified link, after a valid agent output that leaves no verified link (no file), or when no target rule exists (no agent started), 1 when the agent's output is missing, invalid or used a refused tool, and 2 for a usage, repository, registry, file or environment error, including an existing draft; on failure it prints nothing to stdout."
- **INV-07 / INV-08** reworded so that "an active guarding test" means an active test linked by a marker or a registry link, and so that a broken registry link fails `check` (Q3). **INV-09** reworded to include registry links in "every guarding test removed or newly skipped".
- `link.ts` joins `contract_paths` and the components of INV-11, INV-12, INV-13 and INV-15.

## 📝 Non-goals

- Writing tests, or editing test files in any way (N03, R01).
- Judging whether a passing test proves the rule beyond the owner's link review. That is R09 (verify), not this spec (D27).
- Changing `propose`: its prompt, draft and outputs stay as they are.
- Running tests or reading test-runner reports (#79).
- Removing or deprecating markers.

## 📝 Relation to #79 and #28, and a recommended order

- **#79 (test-runner report).** The identifier is chosen so that a runner report entry maps to it without guessing: pytest's node id (JUnit `classname` + `name`), and vitest's ` > `-joined titles (JUnit `name`; JSON `ancestorTitles` + `title`). #79 can then report *executed* for registry links exactly as for markers. #79 should reuse this identifier rather than define its own. Expanded `.each` names are #79's problem (Q9).
- **#28 (vitest collected set).** Registry links use the same scanned set as markers, so #28 makes both stricter at once. Until #28 lands, a link to a vitest file excluded by `test.exclude` counts as coverage, the same known limit markers have today.
- **Recommended order (a recommendation only; the owner decides):**
  1. Run the measurement now. It needs no code and gates phase 2 only (D32, Q8).
  2. Phase 1, registry links in the format and in `check`/`check --base`, may start before or alongside the measurement, as its own `contract-change` PR with a maintainer's approval. It is useful on its own, because a user can write links by hand.
  3. Phase 2, the `link` command, only after the measurement passes.
  4. #28 is independent and small. It can land at any time; before or with phase 1 is best, because links inherit its exclusions.
  5. #79 after phase 1, so its spec builds on the identifier fixed here.

## 📋 Phasing

- **Phase 0, measurement (no code). Passed on 2026-12-12.** Run, judge and record as above. Exit: the owner records pass or fail on the D32 row. Gates phase 2 only. Result: precision 85 / 88 = 96.6%, rule recall 48 / 54 = 88.9%, minimum size met (`.ai/specs/research/2026-12-12-link-measurement.md`); phase 2 is unblocked.
- **Phase 1, registry links** (one `contract-change` PR, `risk-high`, maintainer approval; not gated by the measurement, may land before phase 0): schema + `docs/format.md` (Q1 path), `check.ts` resolution and `linkProblems`, `base.ts` reasons, `index.ts` output, BACKWARD_COMPATIBILITY.md, INV-07/08/09 rewording with tests. Works without phase 2.
- **Phase 2, `invariantly link`** (one `contract-change` PR, `risk-high`; unblocked: phase 0 passed on 2026-12-12; consider the unmeasured prompt wording change under *The prompt*): runner second schema, `link.ts`, `prompts/link-v1.md`, INV-21/22, README.

## 📋 Implementation Plan

Phase 0 has no code and passed on 2026-12-12. Q1–Q8 are answered. Phase 1 may start before phase 0, as its own `contract-change` PR with a maintainer's approval. Phase 2 is unblocked.

### Phase 1: registry links

1. **Characterize first:** add tests that pin today's `check --base` reasons and `links[]` shape for marker-only registries (`base.test.ts`, `check.test.ts`). They must pass unchanged at the end of the phase.
2. Schema + `docs/format.md`: the `tests` field, the identifier, the minimum CLI version, and the reworded version sentence (Q1). Add `validate.test.ts` cases for good, empty, `::`-less and repeated entries.
3. `check.ts`: build identifiers from the existing scan (vitest suite chain, pytest node path), resolve links per the table, add `via`, `linkProblems` and `link-outside-test-set`. Add `[INV-07]` tests for active, skipped, deselected, excluded, not-found and ambiguous links in vitest and pytest fixtures.
4. `index.ts`: human lines and summary counts, exit 1 on link problems. Add `[INV-08]` CLI tests against `dist/`.
5. `base.ts`: `link-removed`, `linked-test-removed`, `skip-added` for links. Add `[INV-09]` tests in fixture repositories.
6. `invariants.yaml` (maintainer approves): reword INV-07/08/09. Update BACKWARD_COMPATIBILITY.md §1/§2/§3 and README. Run `pnpm test`, `pnpm run validate`, `pnpm run check`.

### Phase 2: `invariantly link`

1. `runner.ts`: split `RUN_ARGS` into two frozen constants by output schema. `[INV-13]` tests prove the tools and flags are identical apart from the schema.
2. `prompts/link-v1.md` + hash pin test, and `LINKS_SCHEMA`.
3. `link.ts` steps 1–9 with injected dependencies. Tests: order of checks, CI (`[INV-12]`), missing or invalid registry, nothing to link.
4. Step 11 verification with a stub agent output covering every drop code. A boundary test proves no agent-named path is opened (`[INV-21]`).
5. Draft build and write, exclusive (`[INV-21]`); output and exit codes (`[INV-22]`); notice wording (`[INV-15]`).
6. `invariants.yaml` (maintainer approves): INV-21, INV-22, `link.ts` in `contract_paths` and components. Update README and BACKWARD_COMPATIBILITY.md §2–§4. Run the full validation commands.
