# `invariantly check` reads pytest invariant markers

Extends: none (no prior spec covers `check`; current behavior is `packages/cli/src/check.ts` from #20, issue #13)

Source: issue #14 (E02-S02, epic #12, depends on #13 — closed). Design authority: `.ai/specs/product-brief.md` (D09, D13, D15 step 1, R01, R03, R08), `docs/format.md`, `BACKWARD_COMPATIBILITY.md`.

## 📝 TLDR

The owner's pilot has Python repositories as well as TypeScript ones. Their tests mark rules with `@pytest.mark.invariant("INV-NN")` (the syntax `docs/format.md` already documents), but `invariantly check` reads only vitest `[INV-NN]` names today, so every rule a pytest suite guards is reported as untested. Proposed: `check` also finds pytest test files, reads their invariant, skip and xfail markers as text without running Python, and combines them with vitest markers in the same report, exit codes and `--json` output. A green check confirms static marker coverage under the supported pytest configuration and source markers. Runtime collection and test outcomes are outside that guarantee.

## 📝 Problem Statement

- `docs/format.md` (Linking tests to rules) says "pytest support is planned". In a Python repository `check` finds no test files, reports every rule as having no active test, and exits `1`. The owner cannot use `check` on the Python side of the pilot.
- The brief makes pytest marker collection part of D15 step 1 (`check`, pytest/vitest marker collection, the GitHub Action). That step needs no AI and is not waiting on the A02 result.
- Evidence covers the owner's own pilot only (brief: "scoped to the owner as the pilot user"). This spec does not show that anyone else needs it (A01).

## 📝 Proposed Solution

Extend `check` with a second, Python-specific scanner beside the existing vitest scanner in `check.ts`:

1. **Discovery.** The directory walk also collects Python test files using the supported pytest settings, with `test_*.py` and `*_test.py` as the default filename patterns. Python files under a `venv` or `site-packages` path segment are excluded. Directories already skipped for every file stay skipped: dot-directories (so `.venv` and `.tox`), `node_modules`, `dist`, `build`, `coverage`. The JavaScript file set does not change.
2. **Scanning.** A small text tokenizer for Python (comments, all string forms including triple-quoted and prefixed strings, brackets, line continuations, indentation) finds decorators, `def`/`async def`, `class` and `pytestmark = …` statements. It never imports, compiles or runs the file.
3. **Linking.** Each collected pytest test becomes one or more `TestLink`s, in the same shape vitest tests use. Unknown ids become `unknownMarkers`. The existing rule loop computes `untested` across both kinds unchanged.

**Alternatives considered**

- *Run `pytest --collect-only` and read the marks.* This gives exact results, but it executes the repository's conftest and imports, and needs a Python interpreter in CI. It breaks INV-05 ("never runs the repository's tests or code") and the issue's negative criterion. Rejected.
- *Use a Python AST library through WASM or a native parser dependency.* That adds a runtime dependency (ask-first under AGENTS.md) and imports outside INV-05's allowed list, for a grammar subset a ~200-line tokenizer handles. Rejected for 0.1. Reconsider if the tolerant scanner misses real-world cases.
- *A regex over raw lines.* It cannot tell a decorator from a docstring or comment, and cannot scope class markers to methods. Rejected, because the vitest scanner was built as a tokenizer for the same reason.

## 📝 Delta

### Capability: check-test-discovery

**MODIFIED** — `check` scans `*.test.*` / `*.spec.*` files under the registry's directory (BACKWARD_COMPATIBILITY.md §4).
- WHEN `check` runs, THEN it also scans Python files under the registry directory selected by the supported `testpaths`, `python_files` and `norecursedirs` settings, except Python files under a `venv` or `site-packages` path segment, and except directories already skipped for all files.
- WHEN `addopts` contains a supported `-m "not NAME"` filter, THEN a Python test with the named static mark is deselected and provides no coverage.
- WHEN a repository contains only vitest files, THEN the scanned set, `testFileCount` and report are unchanged.
- WHEN a repository contains both, THEN `testFileCount` counts both kinds and one report covers both.
- Frozen by: existing `[INV-07] reports every problem in one run, across files` and `passes when every rule has an active test…` in `packages/cli/test/check.test.ts` (characterization step 1.1 pins the JS-only discovery set before the change).

### Capability: check-pytest-markers

**ADDED** — pytest invariant markers link tests to rules.
- WHEN a collected test function carries `@pytest.mark.invariant("INV-02")`, THEN INV-02 is covered by an active test.
- WHEN a test class carries the marker, THEN every collected test method in the class (including nested test classes) links to that id.
- WHEN one marker lists several ids (`invariant("INV-01", "INV-02")`), or a test carries several invariant markers, THEN each id links.
- WHEN a module or class assigns `pytestmark = pytest.mark.invariant(…)` (alone, or in a list or tuple), THEN it applies to every collected test in that scope.
- WHEN an invariant marker names an id not in the registry, THEN `check` reports the file, the line of the decorated `def`/`class` (or of the `pytestmark` assignment) and the id in `unknownMarkers`, and exits `1`.
- WHEN a test, its class or its module carries a decorator or `pytestmark` entry whose last dotted name is `skip`, `xfail`, `skipIf`, `skipUnless` or `expectedFailure`, THEN its links are inactive. This matches any prefix (`pytest.mark.skip`, `mark.skip`, `unittest.skip`, a bare `@skip`), with any condition or arguments. A rule guarded only by such tests is reported untested, with the count in `skipped`.
- WHEN an otherwise active Python test has a `skipif` decorator or inherited `pytestmark` entry, THEN it counts as covered and emits a warning, “coverage depends on a runtime condition”. The scanner does not evaluate the condition.
- WHEN a module calls `pytest.skip(…, allow_module_level=True)` or raises `SkipTest` / `unittest.SkipTest` at module level, THEN every test in the module is inactive.
- WHEN a module or class sets `__test__ = False`, or a `Test*` class defines `__init__`, THEN pytest does not collect it, and its functions link nothing. Their invariant ids are still checked for unknown ids.
- WHEN an invariant marker appears in a comment, a string or docstring, on a non-test function such as a fixture or helper, or in `conftest.py`, THEN it links no test. A marker of the first kind is ignored entirely. A marker on a non-test function in a test file is still checked for unknown ids.
- WHEN `check` runs on any repository, THEN no Python interpreter, pytest or package manager is started and nothing is installed — Hypothesis in particular (R08).
- WHEN the scanner detects an unterminated string or unbalanced brackets, THEN no test in that file contributes coverage or skipped counts. The report names the file and first fault position as the reason coverage was withheld. Complete markers recognized before the fault still participate in unknown-id reporting.
- Frozen by: none — new behavior; new `[INV-05]`/`[INV-07]`/`[INV-08]` tests in Phase 2 cover it.

## 📝 Architecture

```mermaid
flowchart LR
  CLI["index.ts — check command (existing; help text changed)"] --> CF["checkFile (existing)"]
  CF --> CFG["Read pytest configuration"]
  CFG --> W["findTestFiles (existing; + pytest patterns)"]
  W -->|"*.test.* / *.spec.*"| JS["findTests — vitest scanner (existing, unchanged)"]
  W -->|"test_*.py / *_test.py"| PY["findPytestTests — Python scanner (new)"]
  JS --> L["TestLink[] (existing shape)"]
  PY --> L
  PY --> D["Source diagnostics on stderr"]
  CFG --> D
  L --> R["untested / unknownMarkers / links (existing)"]
```

Configuration narrows the Python discovery and marker sets before linking. The scanner passes source diagnostics to the CLI separately from coverage links.

- **Module.** The scanner and static config handling live in `packages/cli/src/check.ts`, next to the vitest scanner. That keeps it inside an existing contract path. It needs no `invariants.yaml` change, and the `[INV-05]` import-allowlist test (exact imports of `check.ts`) and the `[INV-06]` file list keep guarding it without edits. It exports `findPytestTests(source): FoundTest[]` for unit tests, mirroring `findTests`. It is not added to the package `exports`.
- **Shared types.** `FoundTest` (`kind`, `name`, `line`, `active`, `ownMarkers`, `markers`) is reused. `kind: "suite"` is a test class; `kind: "test"` is a collected function or method.
- **Configuration.** In the registry directory, use the first applicable file in this order: `pytest.ini` (`[pytest]`, even if empty), `pyproject.toml` (`[tool.pytest]` or `[tool.pytest.ini_options]`, native table first), `tox.ini` (`[pytest]`), `setup.cfg` (`[tool:pytest]`). Do not merge files or launch pytest. Read `testpaths` as root-relative discovery roots, using the registry directory when unset or empty. Read `python_files` as basename globs replacing the defaults and `norecursedirs` as directory basename globs pruning Python discovery in addition to the CLI’s existing exclusions. Accept whitespace-separated lists, including multiline values, and TOML arrays. [pytest configuration reference](https://docs.pytest.org/en/stable/reference/customize.html)
- **Marker filtering.** Tokenize string-valued `addopts` with quote handling and read array-valued `addopts` as argument tokens. Support a single negated marker name in `-m "not NAME"`, using the last `-m` if repeated. Match exact names from literal `pytest.mark.NAME` decorators and `pytestmark` entries at module, class and function scope. A deselected test produces no coverage or skipped count. Unsupported selection expressions and malformed supported configuration produce a diagnostic and withhold Python coverage, while vitest scanning continues. CLI overrides, environment options, plugins and other pytest settings are outside this scope. [pytest marker selection](https://docs.pytest.org/en/stable/example/markers.html)
- **Eligible tests.** Module-level functions named `test*` and methods named `test*` in classes named `Test*` or classes with a direct syntactic base name ending in `TestCase` (including dotted names such as `unittest.TestCase`). Nested classes may qualify through eligible parent classes. Imports, aliases and transitive inheritance are not resolved. Functions defined inside functions are not eligible.
- **Recognized marker spellings.** The scanner uses a literal spelling for invariant markers and a broader match for skip markers to reduce the chance of crediting a skipped test.
  - **Invariant markers** must be spelled exactly `pytest.mark.invariant(…)`. Aliases such as `from pytest import mark` or `inv = pytest.mark.invariant` are not resolved, so a test marked through an alias shows up as untested.
  - **Conditional skips** match final name `skipif` and warn for otherwise active links.
  - **Inactivating markers** match on the last dotted name only: `skip`, `xfail`, `skipIf`, `skipUnless`, `expectedFailure`, whatever the prefix. So `@mark.skip`, `@skip` (after `from unittest import skip`) and `@pytest.mark.xfail(strict=True)` all count.
- **Scope switches** that pytest applies before running a test are read statically:
  - `pytest.skip(…, allow_module_level=True)` or `raise SkipTest` / `unittest.SkipTest` at module level makes the module inactive.
  - `__test__ = False` in a module or class body, or `def __init__` in a `Test*` class, means pytest does not collect it.
- **Invariant arguments.** Every positional string literal is an id, including implicitly concatenated literals. Any other argument (a variable, an f-string, a keyword) is ignored. A string that is not a rule id is reported in `unknownMarkers`, as it is for a vitest marker naming a missing rule.
- **Test name** in `TestLink.test`: the pytest node path within the file, `Class::Nested::test_name` or `test_name`, so a reader can run `pytest file::name`.
- **Line**: the line of the `def`/`class` keyword, not the decorator. That is the same line pytest reports and stays stable when decorators are reordered.
- **Read-only, no network, no processes.** `check.ts` keeps exactly its current imports (`node:fs/promises` `readdir`/`readFile`, `node:path`, `yaml`, `./validate.js`). INV-05, INV-06 and R03 hold by construction and stay guarded by their existing tests.

## 📝 API Contracts

Preserve the JSON shape and exit codes:

- **Exit codes** (INV-08, BACKWARD_COMPATIBILITY.md §2): unchanged meanings. pytest problems map to the existing `1`; an unreadable `.py` file maps to the existing `2` (the same path as an unreadable `.ts` file).
- **`check --json`** (§3): same fields. `links[]` and `unknownMarkers[]` may now hold `.py` files; `test` holds the pytest node path; `testFileCount` counts both kinds. No new field.
- **Discovery set** (§4): widened. §4 states "widening it is compatible". `BACKWARD_COMPATIBILITY.md` §4 text is updated to name the pytest patterns.
- **Diagnostics.** Write warnings to stderr in both modes. Report the first lexical fault per file as a registry-relative `file:line:column` with one-based coordinates and a message that the file supplies no coverage. Use the offending token, the unmatched opener, or the start of an unterminated string as the fault position. For `skipif`, report the test location and “coverage depends on a runtime condition”. Warnings do not change the exit code by themselves.
- **Human output and `--help`**: the help line for `check` names both file kinds. Message wording is not a contract.

The implementation PR changes `check.ts`, a contract path: it carries `contract-change` and needs a human maintainer's review (AGENTS.md Always #1). It does not change the registry format, the schema or a rule.

## 📝 Edge Cases & Failure Scenarios

| Case | Behavior |
|---|---|
| `@pytest.mark.skipif(sys.platform == "win32", …)` on Linux CI | Covered with a warning when otherwise active. The condition is not evaluated. Documented in `docs/format.md`. |
| `xfail(strict=True)` | Inactive. An expected failure does not guard a promise. |
| `pytest.skip()` inside a test body, or `pytest.importorskip()` | Not detected: whether it runs depends on executing code. The test counts active. Documented as a known limitation. Module-level `pytest.skip(…, allow_module_level=True)` and `raise SkipTest` *are* detected. |
| `@skip` / `@mark.skip` through an import alias | Inactive (inactivating markers match on the last name). |
| `class TestX:` with `def __init__`, or `__test__ = False` | Not collected. Its tests link nothing. |
| `pytest.param(…, marks=pytest.mark.skip)` in `parametrize` | The test stays active: other parameters still run. |
| `pytestmark = [pytest.mark.skip, pytest.mark.invariant("INV-01")]` at module level | Every test in the module links INV-01 inactive. |
| Marker on a fixture or helper (`def make_order()`) | No link. An unknown id in it is still reported. |
| Invariant marker spelled through an alias (`@mark.invariant`) | Ignored. The rule shows as untested — visible, not silent coverage. |
| Detectable lexical fault, such as an unterminated string or unbalanced brackets | The file still counts toward `testFileCount`, but provides no test links or skipped counts. Report unknown ids from complete markers recognized before the fault. The report includes the first fault position, and scanning continues in other files. The tokenizer checks lexical structure only. |
| `pytest.ini` sets `testpaths = tests`, and `examples/test_demo.py` has a qualifying marker | The file is outside the configured discovery roots and supplies no coverage. |
| `class OrderChecks(TestCase)` defines a marked test method | The method is eligible by the base name suffix. An imported alias with a different suffix supplies no eligibility. |
| `test_x.py` inside `venv/`, `.venv/`, `site-packages/`, `node_modules/` | Not scanned. |
| `test_x.py` in `build/` or `dist/` | Not scanned (existing skip, applies to all files). |
| A `.test.ts` file inside a `venv/` directory | Still scanned, as today: JS discovery is unchanged. |
| Very large repositories / deep venvs | The walk already enters non-dot directories today. Excluded Python paths are filtered by name, so Python adds no new I/O beyond reading matching files. |
| Windows line endings, BOM | Handled like the vitest tokenizer (`\r` and BOM as whitespace). |
| An id string such as `"INV-2"` or `"inv-02"` | Reported in `unknownMarkers` (names no rule). |

## 📝 Risks & Impact Review

- **Static reading can miss what pytest decides at runtime** (aliases, dynamic marks from `conftest.py` hooks, runtime skips). The design leans toward reporting a rule as untested rather than counting a skipped test. Runtime skips, unsupported collection settings, and Python syntax errors outside the tokenizer’s checks can all make a marked test appear active under the static rules.
- **An upgrade can turn a green `check` red.** A repository that already has `test_*.py` files with invariant markers naming retired or foreign ids exits `0` today and `1` after upgrading, because those markers become `unknownMarkers`. The exit codes keep their documented meanings (§2), but the result for the same repository changes. The release notes must say so. The fix on the user's side is to correct the marker or the registry.
- **Hard-to-reverse surfaces.** The supported configuration formats, discovery rules and stderr diagnostics become observable behavior. Keep the compatibility documentation aligned with the supported scope.
- **Contract path.** The implementation edits `check.ts`: it is a `contract-change` PR that needs a human review, and automation must not merge it (automerge `humanOnlyLabels`).
- **No new rule.** INV-05..INV-08 are already framework-neutral ("the repository's tests or code", "every test marker"). This spec adds pytest-specific tests under those ids and does not change their `statement`, `status` or `id`.

## 📝 Decisions in play

- **D09** — registry format. The marker syntax follows `docs/format.md`. Unchanged.
- **D13** — CI runs `check` without AI. Preserved.
- **D15 step 1** — pytest/vitest marker collection. This spec implements the pytest half.
- **R01** — the tool never changes the registry on its own. `check` stays read-only (INV-05).
- **R03** — no AI calls in CI. Preserved (INV-06).
- **R08** — Hypothesis only after consent at `init`. `check` installs and runs nothing. Covered by the negative test.

None is superseded. Owner: project owner.

## Resolved assumptions (autonomous defaults)

| # | Question | Applied default | Why | Confirm? |
|---|---|---|---|---|
| Q1 | Default pytest file globs and exclusions? | `test_*.py`, `*_test.py`. Python files under `venv` or `site-packages` path segments excluded. Existing skips (dot-dirs incl. `.venv`, `node_modules`, `dist`, `build`, `coverage`) kept. JS discovery unchanged. | pytest's own default `python_files`. Applying the Python exclusions to `.py` files only avoids narrowing the JS set (a §4 breaking change). | reversible |
| Q2 | Honor pytest collection settings? | Read the four supported config files and apply `testpaths`, `python_files`, `norecursedirs` and supported negated marker filters. | Excluded Python tests supply no coverage. | confirmed |
| Q3 | Which marker spellings to recognize? | Literal invariant markers. Unconditional skips and xfails are inactive. `skipif` supplies coverage with a warning when otherwise active. | Conditions remain unevaluated. | confirmed |
| Q4 | Support `pytestmark = …` at module and class level? | Yes, for invariant and skip/skipif/xfail marks. | Without it, a module-level `pytestmark = pytest.mark.skip` would make skipped tests count as coverage, which is exactly what INV-07 forbids. | reversible |
| Q5 | Where does the scanner live? | In `packages/cli/src/check.ts`. | Keeps it inside an existing contract path and under the existing INV-05/INV-06 import tests. A new module would escape both and require an `invariants.yaml` change (ask-first). | reversible |
| Q6 | Add a new rule for pytest? | No. Add pytest tests under INV-05, INV-07 and INV-08. | The existing statements already cover any test framework. Adding a rule is ask-first. | reversible |
| Q7 | Credit markers in files with detectable lexical faults? | Withhold coverage from the entire file and report the first fault position. | A marker before the fault cannot make the file count as coverage. | confirmed |
| Q8 | Recognize classes based on a `TestCase` base? | Accept `Test*` classes and direct base names ending in `TestCase`. | Supports common unittest spellings without resolving imports. | confirmed |

## 📋 Phasing

- **Phase 1 — Python scanner (no user-visible change).** `findPytestTests` with unit tests. It is not yet wired into discovery, so `check` output is identical.
- **Phase 2 — Discovery and linking.** Wire pytest files into `checkFile`, add the `[INV-NN]` behavior tests, and update the docs. This phase ships the feature.

Each phase is independently shippable. Phase 1 is inert until Phase 2 wires it in.

## 📋 Implementation Plan

### Phase 1 — Python scanner

1. **Characterize JS discovery.** Add a test pinning today's JS-only discovery: a repository with `a.test.ts`, `b.spec.js`, `venv/c.test.ts`, `.venv/d.test.ts` and `test_e.py` currently gives `testFileCount` 3: it scans `venv/c.test.ts`, and skips `.venv/` and `test_e.py`. Add the `test_e.py` case later as a WHEN in Phase 2. Leaves the app working: tests only.
2. **Python tokenizer.** In `check.ts`, add a tokenizer producing identifiers, strings (`'`, `"`, triple-quoted, `r`/`b`/`f`/`u` prefixes and combinations), punctuation, and logical-line starts with indentation (bracket depth and `\` continuation join lines). `#` comments are dropped. Unit tests in `check.test.ts`: strings and comments containing `@pytest.mark.invariant("INV-01")` produce no decorator; line numbers are correct across triple-quoted strings.
3. **`findPytestTests`.** Build decorators, `def`/`async def`/`class` scopes by indentation, and `pytestmark` assignments into `FoundTest[]`, with marker inheritance (module → class → nested class → method) and the activity rules from the Delta. Unit tests mirror the `findTests` block: function, class, nested class, several ids, several markers, `pytestmark` (single, list, tuple), skip/skipif/xfail/unittest variants at each level including alias spellings (`@mark.skip`, bare `@skip`), module-level `pytest.skip(…, allow_module_level=True)` and `raise SkipTest`, `__test__ = False`, `Test*` classes with `__init__`, non-test functions, functions inside functions, invariant-marker aliases ignored, the `Class::test` name, the `def` line.

### Phase 2 — Discovery, linking and docs

4. **Discovery.** In `findTestFiles`, also collect `test_*.py` / `*_test.py`, excluding Python files with a `venv` or `site-packages` path segment. Read supported configuration, apply discovery and marker filtering, and route diagnostics to stderr at the CLI boundary. Dispatch by extension in `checkFile` to `findTests` or `findPytestTests`. Extend the step-1 characterization test: `test_e.py` now counts (`testFileCount` 4); `venv/c.test.ts` is still scanned; `venv/test_f.py` and `lib/site-packages/test_g.py` are not.
5. **Behavior tests** in `packages/cli/test/check.test.ts`, one per acceptance criterion of #14, each named with its rule:
   - `[INV-07] links a pytest test function marked invariant("INV-02")`
   - `[INV-07] a marker on a pytest test class covers every test in it`
   - `[INV-07] several ids in one pytest marker, and several markers on one test, each count`
   - `[INV-07] reports the file and line of a pytest marker that names an unknown rule`
   - `[INV-07] does not count a pytest test that is also skip / xfail` (parameterized over function, class and `pytestmark` levels, and alias spellings)
   - `[INV-07] does not count tests in a module skipped at module level, or in a class pytest does not collect`
   - `[INV-07] credits pytest tests selected by static configuration and warns on skipif` — parameterize one case over the four config files. Give each of `testpaths`, `python_files`, `norecursedirs`, `-m "not slow"` and unconditional skip its own independently excluded test and rule. Verify an otherwise eligible `skipif` case covers its rule and emits the warning.
   - `[INV-07] withholds file coverage and reports the first Python lexical fault` — put a valid marked test and a complete unknown-id marker before the fault. Assert they supply no coverage, the report includes the relative file and first fault line and column, the unknown id is reported, and a valid sibling file still supplies coverage.
   - `[INV-07] credits methods in Test-prefixed classes and direct bases ending in TestCase` — exercise both eligibility routes and a nonmatching alias that supplies no coverage.
   - `[INV-07] combines vitest and pytest markers in one report`
   - `[INV-05] never runs Python or installs anything when scanning pytest files` — fixture `test_a.py` whose execution would write a sentinel file (and a `conftest.py` doing the same); assert no sentinel appears, and that the existing import-allowlist test still passes unchanged.
6. **CLI test** in `cli.test.ts`: `[INV-08] exits 0 for a pytest-only repository whose rules all have active tests, 1 when one is only skipped`. Runs the built `dist/`.
7. **Docs, in the same PR.**
   - `docs/format.md`: replace "pytest support is planned" with the supported spellings, scopes, skip semantics and limits (runtime skips, configuration and marker-filter scope, conditional-skip warnings, class-name and base-name rules, and lexical fault diagnostics).
   - `README.md`: move pytest `check` out of the planned list.
   - `--help` in `index.ts`: name `test_*.py` / `*_test.py`.
   - `BACKWARD_COMPATIBILITY.md` §4: name the pytest patterns and the Python-only exclusions.
8. **Dogfood and gate.** Run `pnpm test`, `pnpm run validate` and `pnpm run check`; the last stays green on this repository, which has no Python. Add the upgrade note (pre-existing pytest markers with unknown ids now fail `check`) to the PR body for the release notes. Open the PR with `contract-change` (it edits `check.ts`), `Refs #14` / `Closes #14`, and leave the merge to a human.
9. **Archive.** After merge, fold this spec's Delta into the capability description in `docs/format.md` (already done in step 7) and mark the spec `Status: implemented` in its header.
