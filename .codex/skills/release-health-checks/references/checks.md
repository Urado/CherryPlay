# Running release health checks

From the repository root, run the PowerShell entrypoint directly:

```powershell
./.codex/scripts/release-health-checks.ps1
```

- `-DryRun` prints the command plan without execution or dependency installation.
- `-Install` restores npm dependencies using existing lockfiles, starting with
  the shared ESLint config and Components before its consumers. Default: reuse
  installed dependencies. Restore failures block dependent steps; no fallback.
- `-Docker` adds image builds; use only when image validation was requested.
  Backend DB/container tests require Docker even without this image-build flag.

The runner composes backend tests, formatting, frontend tests/checks/builds,
desktop Jest and workflow-contract tests, dependency audits, and desktop build.
It prints a short per-step status and writes full logs beneath
`artifacts/local-validation/checks-*/`. The canonical backend container runner
additionally owns `artifacts/backend-container-integration/` output and cleanup.
Its fast phase repeats by design; do not count that as additional coverage.

For focused work use the separate backend, frontend, desktop, or TypeScript
scripts described in the corresponding guidelines. Read their implementation
only when changing or diagnosing them. Missing tools, infrastructure, and failed
prerequisites are failed/unrun checks, never passes. Local health validation
does not cover signing, every platform package, or a real product UI E2E journey.
