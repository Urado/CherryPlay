# TypeScript code checks

Use the code conventions when designing, changing, or reviewing TS/JS/React
modules, Node scripts, or contract tests. The final lint/format procedure below
applies to CherryPlayWeb, CherryPlayList, and CherryPlayComponents.

## Imports and type boundaries

- Prefer direct module imports inside an application. Use `index.ts` barrels
  for a package's public API, such as `@cherryplay/components`; do not introduce
  internal barrels or shim re-export files without an actual public boundary.
- Use one canonical import path for each module. Respect the owning package's
  aliases; do not mix alias and relative spellings for the same module.
- Do not hide type errors with unjustified `any`, type assertions, or non-null
  assertions. Narrow `unknown` at external boundaries and validate assumptions
  before use. Necessary interoperability or test-double exceptions must be
  localized and explainable; do not disable checks to make a build pass.

## Resource paths in scripts and tests

- Resolve repository files, fixtures, and module-local resources from the source
  module's URL/directory, not from the process working directory. In ESM, use
  `import.meta.url` with URL/path helpers; in CommonJS, use `__dirname`.
- Use `process.cwd()` only when the CLI contract deliberately resolves a user's
  input relative to the caller. Keep that contract explicit.
- When changing file access, inspect nearby scripts/tests for path assumptions
  and verify the affected invocation from its supported working directories.

## Final lint and formatting

Perform one final pass once the intended edits are ready, before reporting
completion. During development, run earlier checks only when they help resolve
a concrete problem. After a formatter or later source edit, rerun the affected
checks; previously successful checks need not all be repeated.

1. Determine files changed by this task, including new files. Do not include
   unrelated pre-existing worktree changes. Split files by owning package.
2. Use the package's installed tools and configuration, with explicit paths
   relative to that package. For JS/TS/JSX/TSX, run local ESLint on those files
   with `--max-warnings=0`. For changed CSS/SCSS supported by its Stylelint
   configuration, run local Stylelint on those files with `--max-warnings=0`.
3. Use local Prettier on changed supported files. Apply formatting only to those
   files, then verify with `--check`. Do not format test files without the test
   permission required by the testing contract.
4. Fix errors and warnings in changed files without disabling rules to hide
   them. If a fix would require unrelated edits or protected test changes,
   disclose the blocker and seek the specific missing permission.

The PowerShell entrypoint verifies explicit repository-relative source paths
using the owning packages' installed tools, without fixes or installations:

```powershell
./.codex/scripts/typescript-checks.ps1 -File CherryPlayWeb/src/utils/apiFetch.test.ts
```

Replace the example path with the files changed by this task; `-File` accepts
an array. Use `-DryRun` to inspect the plan. Do not load the script source for
ordinary runs. Apply needed fixes to the selected files before rechecking.

Do not use `npm run lint:fix -- <paths>` or `npm run format -- <paths>` to scope
checks: the existing scripts already contain `.` and would still process the
whole project. Do not install tools through an unqualified `npx` fallback.

Broaden checks when shared lint configuration, dependency/tool versions, or a
shared public API changed and file-only checks cannot validate the impact.
Typechecking and tests follow the affected behavior/dependency boundary; they
are not limited to linted files. Full-project checks are also appropriate when
explicitly requested for release health. Report commands, results, and any
unavailable dependencies; never call an unrun check passed.
