# Frontend tests

Use for CherryPlayWeb and CherryPlayComponents. Both use Vitest. Follow the shared
testing contract and test-first guidance; existing test files still require
explicit permission. Commands below run from the repository root.

## Focused development checks

Select actual tests for the changed behavior; these existing files illustrate
the runner syntax, not mandatory tests for every change:

```powershell
./.codex/scripts/frontend-tests.ps1 -Project web -TestFile src/utils/apiFetch.test.ts
./.codex/scripts/frontend-tests.ps1 -Project components -TestFile src/types/auth.desktop.test.ts
```

Replace example paths with the relevant files, and confirm the runner found
tests. Web's `test:unit` runs Vitest without its package-wide TypeScript check.
Web's test environment is jsdom; Components defaults to node, so tests that
require a DOM must explicitly select the supported DOM environment.

## Complete package suites

For the affected package's final regression check, or full release health:

```powershell
./.codex/scripts/frontend-tests.ps1
```

Web's full `test` runs `tsc --noEmit` before Vitest. Components' `test` runs
Vitest; its production type/build verification is a separate `npm run build`.
Use `-Project web` or `-Project components` to run just one package, and
`-DryRun` to inspect the command plan without execution. Read each package's
`vitest.config.ts` and scripts only when changing or diagnosing test discovery
or runner behavior. Do not alter configuration to hide failing or unselected tests.

Shared Components changes may affect both Web and Desktop consumers. Include
their relevant regression checks when the public contract or rendered behavior
changes; use the desktop test guide only when that consumer is affected.
These suites do not constitute a real browser or full-product E2E journey.
