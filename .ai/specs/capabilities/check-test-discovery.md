# Capability: check-test-discovery

`invariantly check` lets a maintainer find the vitest and pytest test files that guard rules in one scan of the registry's directory.

## Requirement: Test file discovery

The system SHALL scan `*.test.*` / `*.spec.*` files and the Python test files selected by the supported pytest configuration under the registry's directory (BACKWARD_COMPATIBILITY.md §4).

### Scenario: Python files are scanned
- WHEN `check` runs
- THEN it also scans Python files under the registry directory selected by the supported `testpaths`, `python_files` and `norecursedirs` settings, except Python files under a `venv` or `site-packages` path segment, and except directories already skipped for all files

### Scenario: Negated marker filter
- WHEN `addopts` contains a supported `-m "not NAME"` filter
- THEN a Python test with the named static mark is deselected and provides no coverage

### Scenario: Vitest-only repository
- WHEN a repository contains only vitest files
- THEN the scanned set, `testFileCount` and report are unchanged

### Scenario: Mixed repository
- WHEN a repository contains both
- THEN `testFileCount` counts both kinds and one report covers both

Source: .ai/specs/2026-12-06-check-pytest-markers.md
