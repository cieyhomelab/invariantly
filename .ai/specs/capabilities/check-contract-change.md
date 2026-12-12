# Capability: check-contract-change

Lets a maintainer see, from `invariantly check --base <ref>`, whether a branch changes a promise and why, without reading the whole diff.

## Requirement: Contract-change report against a base ref
The system SHALL report, without changing the exit code, every reason it reports today, plus `link-removed` for a registry link removed since the merge base, `linked-test-removed` for an unchanged link whose test no longer resolves, and `skip-added` for a registry-linked test that became inactive.

When `check` runs with `--base <ref>`, it compares the merge base of `<ref>` and `HEAD` with `HEAD` and reports whether the change is a contract change, with one reason per finding.

### Scenario: Contract path changed
- WHEN a branch changes a file that matches a `contract_paths` glob and `check --base main` runs
- THEN the report marks a contract change and lists a `contract-path` reason with that file; the human report also names the glob it matched

### Scenario: Rule statement edited
- WHEN a branch edits one rule's `statement` (or `status`) in the registry
- THEN the report lists a `registry` reason with the registry path and that rule's id

### Scenario: Rule added or removed
- WHEN a branch adds or removes a rule
- THEN the report lists a `registry` reason with that rule's id

### Scenario: Guarding test skipped
- WHEN a branch adds `.skip` to a `[INV-03]` vitest test, or `@pytest.mark.skip` to an `invariant("INV-03")` test
- THEN the report lists a `skip-added` reason for INV-03 with the test file

### Scenario: Guarding test removed or renamed away
- WHEN a branch deletes a test carrying `[INV-02]`, or renames it so it no longer carries the marker
- THEN the report lists a `marker-removed` reason for INV-02 with the file; if that was INV-02's only active test, coverage also fails as today

### Scenario: Test moved between files
- WHEN a branch moves a guarding test from one file to another and keeps its marker and active state
- THEN no `marker-removed` or `skip-added` reason is reported for that rule

### Scenario: No contract change
- WHEN a branch changes only code outside contract paths and no guarding test
- THEN the report says there is no contract change, and `contractChange` is `{ "changed": false, "reasons": [] }` in `--json`

### Scenario: Advisory only
- WHEN a contract change is found and every rule has an active test
- THEN `check` exits `0`

### Scenario: Invalid registry
- WHEN the registry at `HEAD` is invalid
- THEN `check --base` still lists `contract-path` reasons (using the globs of every registry side that parses as YAML), compares no rules or markers, and exits `1` for the invalid registry

### Scenario: Unknown base ref
- WHEN `--base` names a ref that does not resolve to a commit, or the merge base is missing (for example in a shallow clone)
- THEN `check` exits `2` with a message naming the ref and suggesting a `git fetch`, and prints no report

### Scenario: Read-only
- WHEN `check --base` runs on any repository
- THEN no file, ref or index entry changes, `check` starts no process, and no network or AI call is made

### Scenario: Linked test deleted
- WHEN a PR deletes a test that a registry link names, and leaves the link
- THEN `check --base` reports `linked-test-removed` with the rule id, and `check` exits `1` because of `link-not-found`

Source: .ai/specs/2026-12-06-check-base-contract-change.md
Source: .ai/specs/2026-12-12-link-tests-to-rules.md
