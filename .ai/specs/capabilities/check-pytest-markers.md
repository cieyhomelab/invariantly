# Capability: check-pytest-markers

`invariantly check` lets a maintainer link pytest tests to rules with `@pytest.mark.invariant("INV-NN")` markers, read as text without running Python.

## Requirement: pytest invariant markers link tests to rules

The system SHALL treat a collected pytest test carrying an invariant marker as an active test for the named rule, unless a skip or collection rule makes it inactive.

### Scenario: Marked function
- WHEN a collected test function carries `@pytest.mark.invariant("INV-02")`
- THEN INV-02 is covered by an active test

### Scenario: Marked class
- WHEN a test class carries the marker
- THEN every collected test method in the class (including nested test classes) links to that id

### Scenario: Several ids or markers
- WHEN one marker lists several ids (`invariant("INV-01", "INV-02")`), or a test carries several invariant markers
- THEN each id links

### Scenario: pytestmark
- WHEN a module or class assigns `pytestmark = pytest.mark.invariant(…)` (alone, or in a list or tuple)
- THEN it applies to every collected test in that scope

### Scenario: Unknown id
- WHEN an invariant marker names an id not in the registry
- THEN `check` reports the file, the line of the decorated `def`/`class` (or of the `pytestmark` assignment) and the id in `unknownMarkers`, and exits `1`

### Scenario: Unconditional skip or xfail
- WHEN a test, its class or its module carries a decorator or `pytestmark` entry whose last dotted name is `skip`, `xfail`, `skipIf`, `skipUnless` or `expectedFailure`
- THEN its links are inactive, matching any prefix (`pytest.mark.skip`, `mark.skip`, `unittest.skip`, a bare `@skip`) with any condition or arguments, and a rule guarded only by such tests is reported untested, with the count in `skipped`

### Scenario: Conditional skip
- WHEN an otherwise active Python test has a `skipif` decorator or inherited `pytestmark` entry
- THEN it counts as covered and emits a warning, "coverage depends on a runtime condition"; the scanner does not evaluate the condition

### Scenario: Module-level skip
- WHEN a module calls `pytest.skip(…, allow_module_level=True)` or raises `SkipTest` / `unittest.SkipTest` at module level
- THEN every test in the module is inactive

### Scenario: Not collected
- WHEN a module or class sets `__test__ = False`, or a `Test*` class defines `__init__`
- THEN pytest does not collect it, its functions link nothing, and their invariant ids are still checked for unknown ids

### Scenario: Markers that link nothing
- WHEN an invariant marker appears in a comment, a string or docstring, on a non-test function such as a fixture or helper, or in `conftest.py`
- THEN it links no test; a marker in a comment or string is ignored entirely, and a marker on a non-test function in a test file is still checked for unknown ids

### Scenario: Nothing is run
- WHEN `check` runs on any repository
- THEN no Python interpreter, pytest or package manager is started and nothing is installed

### Scenario: Lexical fault
- WHEN the scanner detects an unterminated string or unbalanced brackets
- THEN no test in that file contributes coverage or skipped counts, the report names the file and first fault position as the reason coverage was withheld, and complete markers recognized before the fault still participate in unknown-id reporting

Source: .ai/specs/2026-12-06-check-pytest-markers.md
