# CherryPlay Codex instructions

## Language

Use English for internal reasoning and working notes. Write user-facing updates
and final answers in the user's language unless they request another language.

## Questions and changes

Answer requests for explanation, analysis, or advice without editing files.
Treat clear requests to implement or fix something as authorization to work,
including requests phrased as questions. If intent is genuinely ambiguous,
explain first and clarify before editing.

## File operations

Always use available MCP tools for file operations when they support the task.
Use another appropriate tool only when MCP cannot perform the required operation.

## Read documentation selectively

For project work, inspect the root README overview and the relevant entries in
`DOCUMENTATION_MAP.yaml` to identify the affected subsystem. Use headings and
search to navigate; do not load every document listed in the map or README.
Read only the task's module documentation and contracts. Follow links when the
task depends on that boundary, not simply because a link exists. For example,
session changes do not require file-browser or styling documentation unless
those systems are actually affected. Ask a focused question only when the
necessary scope cannot be determined from the request and project context.

When behavior changes, update only the affected documentation. HTTP API changes
must update the relevant contract in `CONTRACTS.md` and the server API index
where needed; database schema changes must update `CherryPlayServer/DATABASE.md`.
Keep documented behavior and the implementation consistent.

## Testing contract

Existing tests are read-only unless the user explicitly authorizes changing the
relevant tests. General permission to implement a feature is not permission to
edit existing tests. Never weaken assertions, add skips, change expected values,
or relax test configuration just to make an implementation pass.
For observable behavior, establish the behavioral tests before implementation
and keep the agreed tests independent from production-code fixes.
Before implementing or correcting behavior, or designing/reviewing tests, read
`.codex/guidelines/test-driven-development.md`.

Before planning or running tests, read only the affected area's guide:

- Backend / CherryPlayServer: `.codex/guidelines/backend-tests.md`.
- Web and shared Components: `.codex/guidelines/frontend-tests.md`.
- Desktop / CherryPlayList: `.codex/guidelines/desktop-tests.md`.

Run the referenced scripts directly. Read their implementation only when
modifying or diagnosing them; use `-DryRun` to inspect the planned commands.

## Code comments

Prefer clear names, types, and structure. Avoid comments that narrate the code,
section banners, commented-out code, and routine test-step labels. Keep short
comments explaining a non-obvious constraint, workaround, or decision; include
a precise issue, specification, or decision link when available. Preserve
required tool directives, generated markers, and license notices. Whenever a
source file is edited, review comments throughout the entire file and remove
all comments except these permitted explanations and required notices or
directives, including comments outside the edited lines. This cleanup does not
authorize edits to protected test files or generated files.

## Architecture and final checks

Before designing, changing, or reviewing TypeScript, JavaScript, or React code,
including Node scripts and contract tests, read
`.codex/guidelines/typescript-code-checks.md`. Apply its import, typing, and
resource-path conventions during development; run its lint/format pass at the
end. For CSS-only changes in the frontend packages, read it at final validation.

Before designing, changing, or reviewing visual UI, interaction design, or
styling in CherryPlayList, CherryPlayWeb, or CherryPlayComponents, read
`.codex/guidelines/ui-design.md`. Apply the shared shell design and preserve
the independent PartyTheme boundary, including for CSS-only changes.

Before designing, changing, or reviewing C# code, read
`.codex/guidelines/csharp-code-style.md`. Target onion architecture, thin
application services, and rich domain models.

Before designing, changing, or reviewing HTTP routes, payloads, errors, or API
contracts, read `.codex/guidelines/rest-api.md`. Follow strict resource REST;
existing violations are not a precedent for new design.

Finish JS/TS/React/CSS changes in CherryPlayWeb, CherryPlayList, or
CherryPlayComponents with lint and formatting checks scoped to this task's
changed files. At that final verification stage, read
`.codex/guidelines/typescript-code-checks.md`. Do not repeat full-project lint
after every edit. Reserve full release validation for a requested health check.

## First setup

For clean-clone dependency installation and first desktop launch, follow
[`FIRST_START.md`](FIRST_START.md).

## Docker from the sandbox

The `workspace-write` sandbox may block access to Docker Desktop's daemon named
pipe (`npipe://./pipe/docker_engine`). Writable workspace roots do not grant
daemon access. When a task needs local Docker, request narrow, command-level
sandbox escalation or user approval for the specific Docker command. Avoid
recommending Full Access for routine Docker use; Windows elevated sandbox mode
alone does not guarantee access to the Docker pipe.
