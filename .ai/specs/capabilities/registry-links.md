# Capability: registry-links

Lets a maintainer link existing tests to rules in `invariants.yaml` itself, by test identifier, so that `invariantly check` counts them like marked tests without any change to the test files.

## Requirement: Optional `tests` list per rule
The system SHALL accept an optional `tests` list of unique test identifiers (`<file>::<name>`) on a rule, and `validate` SHALL check only its shape.

### Scenario: Valid list
- WHEN a rule has `tests: ["a.test.ts::suite > case"]`
- THEN `validate` exits `0`

### Scenario: Bad entry
- WHEN a `tests` entry is empty, has no `::`, or is repeated
- THEN `validate` exits `1` and names `/rules/<i>/tests/<j>` (or `/rules/<i>/tests` for a repeat)

Source: .ai/specs/2026-12-12-link-tests-to-rules.md

## Requirement: Registry links count like markers
The system SHALL count a rule as covered when at least one active test is linked to it by a marker or by a registry link, using the same activity rules for both.

### Scenario: Linked active test, no marker
- WHEN a rule has no marker but a `tests` entry naming an active scanned test
- THEN `check` reports the rule covered, lists the link with `via: "registry"`, and exits `0` if nothing else fails

### Scenario: Linked skipped test
- WHEN the only linked test is skipped or deselected
- THEN the rule is in `untested` with `skipped: true` and `check` exits `1`

### Scenario: Linked test outside the test set
- WHEN the linked file is excluded by discovery or pytest configuration
- THEN a `link-outside-test-set` warning is reported and the link gives no coverage

Source: .ai/specs/2026-12-12-link-tests-to-rules.md

## Requirement: Broken links are errors
The system SHALL report a link whose identifier matches no scanned test as `link-not-found`, and one that matches several as `link-ambiguous`, in `linkProblems[]`, and SHALL exit `1`.

### Scenario: Renamed test
- WHEN a linked vitest test's title changes and the registry is not updated
- THEN `check` reports `link-not-found` for that entry and exits `1`

Source: .ai/specs/2026-12-12-link-tests-to-rules.md
