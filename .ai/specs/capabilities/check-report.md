# Capability: check-report

Lets tools read `invariantly check --json` and `validate --json` as a versioned document with structured, non-blocking warnings.

## Requirement: Versioned JSON report
The system SHALL include `"schemaVersion": 1` in every `check --json` and `validate --json` document, and keep every existing field unchanged.

### Scenario: validate --json
- WHEN `validate --json` runs on any registry
- THEN the document has `schemaVersion: 1` and the existing `file`, `ok`, `ruleCount` and `problems`

### Scenario: Open enums
- WHEN a consumer reads `contractChange.reasons[].kind` or `warnings[].code`
- THEN the documented contract says that unknown values must be ignored; a new kind or code is a compatible change within `schemaVersion` 1, and removing or renaming one needs a `schemaVersion` bump

Source: .ai/specs/2026-12-06-check-base-contract-change.md

## Requirement: Diagnostics on stderr
The system SHALL report `check` diagnostics that do not change the result (lexical faults, pytest configuration problems, ignored pytest options, `skipif` coverage) as `warnings[]` entries `{ code, message, path, line? }` in `--json` mode, with nothing written to stderr for them, and as `⚠ …` lines on stderr in human mode. A warning never changes `ok` or the exit code.

### Scenario: skipif in JSON mode
- WHEN `check --json` scans an otherwise active pytest test with `skipif`
- THEN `warnings` holds one `skipif-runtime-condition` entry with the file and the `def` line, stdout holds exactly one JSON document, and the warning is not on stderr

### Scenario: No warnings
- WHEN `check --json` runs and nothing produces a diagnostic
- THEN `warnings` is `[]`, with or without `--base`

### Scenario: Human mode
- WHEN `check` runs without `--json`
- THEN each warning is a `⚠ …` line on stderr, as today

Source: .ai/specs/2026-12-06-check-base-contract-change.md
