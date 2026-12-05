# Security policy

## Reporting a vulnerability

Please report vulnerabilities privately through GitHub: **Security → Report a vulnerability** in this repository. Do not open a public issue.

## Threat model (planned features)

invariantly will analyse repositories you point it at and run their tests. That means it executes code you may not have written. The design rules are:

- Repository code (dependency installs, tests, scripts) runs in a container by default, on a separate `git worktree`, without access to your home directory, SSH keys, tokens or agent credentials, and without network access outside dependency installation. Turning the container off is a per-repository decision you confirm explicitly.
- invariantly never asks for, reads, stores or forwards credentials for AI services. Agents run through the CLI you installed and signed in to yourself, or through an API key you configure.
- Repository content is treated as data, not instructions. Agents work only inside the worktree and propose changes as a branch or pull request; they never push to your default branch.
- The local panel listens on `127.0.0.1` only and requires a one-time token.

The current release (0.0.x) only reads one YAML file and never writes to disk.
