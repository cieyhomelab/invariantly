# Changelog

All notable changes to `@invariantly/cli` are recorded here.

## Unreleased

### Changed

- **`check` fails closed on a vitest/jest test file it cannot tokenize** ([#80](https://github.com/invariantly-dev/invariantly/pull/80), fixes [#76](https://github.com/invariantly-dev/invariantly/issues/76)). A test file with a lexical fault (an unterminated string or template literal, or an unbalanced bracket) now gives a `lexical-fault` warning and supplies no coverage. This includes JSX text with an unpaired quote or bracket, or a `//`: `<p>don't panic</p>`, `<p>:)</p>`, `<a>https://example.com</a>`. Before, such a file could attach a suite's `[INV-NN]` marker to the wrong test without a warning. **`check` can now go from exit 0 to exit 1** on a repository whose rules were covered only by such a file. Workaround: write the text as an expression, `<p>{"don't panic"}</p>`, or move it out of the test file.

### Fixed

- **Quotes that pair up in JSX text no longer give a false green** ([#82](https://github.com/invariantly-dev/invariantly/pull/82), fixes [#81](https://github.com/invariantly-dev/invariantly/issues/81)). In `.tsx` and `.jsx` test files, `check` reads JSX elements as JSX, so quotes, brackets, backticks and `//` in JSX text no longer hide or move tests. In every JS/TS test file, a `'` or `"` directly after a word (`don't`, `it"s`) is a `lexical-fault` unless the word is a keyword a string may follow (`return'x'`, `case"a":`). Malformed or unclosed JSX in `.tsx`/`.jsx` is also a `lexical-fault`. A file that `check` read without a warning may now get one, and its rules may become untested (exit 1). `<p>don't panic</p>` still gives a `lexical-fault` in every file type; the workaround above still applies. See `docs/format.md` → vitest → **Known limits** for what is still read without a fault, mainly JSX text in `.js` files.
- **JSX text in `.js`, `.mjs` and `.cjs` test files no longer gives a false green** ([#84](https://github.com/invariantly-dev/invariantly/pull/84), fixes [#83](https://github.com/invariantly-dev/invariantly/issues/83)). `check` now reads JSX elements as JSX in these files too, as in `.tsx` and `.jsx`. Quotes or backticks that pair up across JSX text (`<p>rock 'n roll</p>` … `<p>'cause</p>`) no longer move a suite's marker to a later test. Malformed or unclosed JSX in these files is now a `lexical-fault`, and so is a Flow-style generic arrow function (`<T>(x: T): T => x`); either can turn exit 0 into exit 1. `.ts`, `.mts` and `.cts` files are not read as JSX.
