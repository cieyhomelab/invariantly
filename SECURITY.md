# Security policy

## Reporting a vulnerability

Please report vulnerabilities privately through GitHub: **Security → Report a vulnerability** in this repository. Do not open a public issue.

## Threat model (planned features)

invariantly will analyse repositories you point it at and run their tests. That means it executes code you may not have written. The design rules are:

- Repository code (dependency installs, tests, scripts) runs in a container by default, on a separate `git worktree`, without access to your home directory, SSH keys, tokens or agent credentials, and without network access outside dependency installation. Turning the container off is a per-repository decision you confirm explicitly.
- invariantly never asks for, reads, stores or forwards credentials for AI services. Agents run through the CLI you installed and signed in to yourself, or through an API key you configure.
- Repository content is treated as data, not instructions. Agents work only inside the worktree and propose changes as a branch or pull request; they never push to your default branch.
- `invariantly doctor` (shipped) finds `claude` in the absolute entries of `PATH` with `stat` and `access` only, runs it as `claude --version` with no input, a 10-second timeout, no shell and your environment unchanged, and prints only the cleaned first line of its output. It never opens the CLI's configuration or credential files, checks no sign-in, installs nothing, and does not run when `CI` is set (INV-11).
- The local panel listens on `127.0.0.1` only and requires a one-time token.
- The GitHub Action (`action.yml`, not yet in a release tag) uses no token, no secret and no AI call, and needs only `contents: read`. Its network access is the npm download of the pinned `@invariantly/cli`, installed with `--ignore-scripts`, and, only when the runner has no Node 22 or newer, a Node download by `actions/setup-node` (pinned by SHA, given an empty token). The pin covers the CLI itself; its dependencies (`ajv`, `yaml`) resolve within their semver ranges at run time. Credential-looking variables from the job (`*TOKEN*`, `*SECRET*`, `*PASSWORD*`, `*_AUTH*`, …) are removed from the environment passed to npm and the CLI. Workflow inputs reach shells only through `env:`, never through `${{ }}` inside a `run:` script. Pin the Action by commit SHA.

The current release (0.0.x) reads the registry and test files as text and never writes to disk; the only process it starts is `claude --version`, from `invariantly doctor`.
