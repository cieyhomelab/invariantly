# Browser provider: none

This repository ships a CLI and a library with no user interface, so browser automation is switched off on purpose. The config selects this descriptor with `browser.provider: "none"`. Every operation below is defined and deliberately does nothing: it installs nothing (no Chrome, no Chromium, no Playwright), launches nothing, and reports that browser QA does not apply.

Browser-capable skills (`om-prepare-test-env`, `om-auto-qa-pr`, `om-integration-tests`) MUST treat this as "browser QA not applicable": report `NOT RUN — no UI (browser.provider: none)` and rely on the validation gate (`pnpm install --frozen-lockfile`, `pnpm test`, `pnpm run validate`) as the evidence. They MUST NOT install a browser or fall back to another provider.

To enable browser work later (for example when the planned local panel on `127.0.0.1` ships), re-run `om-setup-agent-pipeline` and pick `agent-browser` or `playwright`.

## Contract

### ensure-installed

Install nothing. Print:

```text
BROWSER_PROVIDER=none
BROWSER_INSTALLED=0
BROWSER_COMMAND=
BROWSER_VERSION=unknown
BROWSER_NOTES=browser automation disabled: this repository has no UI
```

Exit `0`: this is a configured state, not a failure.

### doctor

Print `BROWSER_NOTES=browser automation disabled: this repository has no UI` and exit non-zero, so no caller believes navigation or screenshots will work.

### open

Not supported. Print `not applicable: browser.provider is none` and exit non-zero.

### snapshot

Not supported. Print `not applicable: browser.provider is none` and exit non-zero.

### interact

Not supported. Print `not applicable: browser.provider is none` and exit non-zero.

### assert

Not supported. Print `not applicable: browser.provider is none` and exit non-zero.

### screenshot

Not supported. Write no file. Print `not applicable: browser.provider is none` and exit non-zero.

### close

No session exists. Exit `0`; safe to call any number of times.

## Rules

- Never install a browser, a browser engine or OS browser libraries for this repository.
- Never substitute a cloud browser or another provider.
- Report browser QA as not applicable, never as passed.
