# Registry format, version 0

The registry is a YAML file, `invariants.yaml`, at the root of the repository. It is the source of truth for the promises the application makes. The machine-readable definition is [`schema/invariants.v0.schema.json`](../schema/invariants.v0.schema.json); this page explains it.

Version 0 is a draft. It may change before 1.0; every change will bump `version`.

## Top level

| Field | Required | Meaning |
|---|---|---|
| `version` | yes | Format version. Must be `0`. |
| `rules` | yes | At least one rule. |
| `contract_paths` | no | Files and globs whose changes change the promises. A pull request that touches them is labelled `contract-change` and needs a human. |

## Rule

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | `INV-` followed by at least two digits, unique in the file. Tests refer to rules by id, so ids are never reused. |
| `statement` | yes | The promise, in one sentence a person can check. Describe the promise, not the current shape of the code. |
| `source` | yes | Where the promise comes from: a decision, a spec, a README section, or code. |
| `rationale` | yes | What goes wrong if the promise is broken. |
| `status` | no | `approved` (a person accepted it), `proposed` (not reviewed yet, the default), `to-confirm` (inferred from code; may describe a bug). |
| `check` | no | `example`, `integration`, `architecture`, `graph`, `property` or `stateful`. |
| `components` | no | Paths or component names the rule watches. |

## Linking tests to rules

A test that guards a rule carries its id: `[INV-02]` in the test name (or an enclosing `describe` name) in vitest, `@pytest.mark.invariant("INV-02")` in pytest. `invariantly check` links vitest tests to rules today and fails when a rule has no active test (skipped and todo tests do not count) or a marker names a rule that does not exist; pytest support is planned.

```bash
npx @invariantly/cli check [file] [--json]
```

## Validating

```bash
npx @invariantly/cli validate [file] [--json]
```

Exit codes: `0` valid, `1` invalid registry, `2` usage or file error. Validation only reads the file.
