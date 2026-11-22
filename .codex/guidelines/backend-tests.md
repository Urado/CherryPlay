# Backend tests

Use for CherryPlayServer and CherryPlayServer.Tests. The suite uses NUnit.
Launch commands below from the repository root. Follow the shared testing contract
and test-first guidance; existing test files still require explicit permission.

## Preparation and fast tests

The PowerShell entrypoint restores/builds the test project and runs the selected
suite with the explicit CI category exclusions. Fast is the default:

```powershell
./.codex/scripts/backend-tests.ps1 -Suite fast -Filter StreamingServiceRegressionTests
```

Replace the example filter with the relevant fixture/method name fragment, or
omit it for the complete fast suite. Do not call plain `dotnet test` as a fast
check: it selects all categories. The script rebuilds before testing.
Confirm a focused selection found tests; an empty selection is not a pass.
Fast coverage can include in-process API fixtures; do not call it all unit tests.

## PostgreSQL and container coverage

Run IntegrationDb when persistence, transactions, migrations, or EF behavior is
affected, or as part of full health validation:

```powershell
./.codex/scripts/backend-tests.ps1 -Suite db
```

`PostgresContainerFixture` starts PostgreSQL 16 through Testcontainers by default;
Docker must be accessible. No manually configured database is required. If
`CHERRYPLAY_INTEGRATION_DB_ADMIN_CONNECTION_STRING` is set, verify it names the
intended disposable database environment; do not enable remote-admin access for
a routine local check.

`ContainerIntegration` is a mixed category, including database-only and
HTTP/SignalR fixtures. Its services and variables are provisioned by the canonical
runner, which also exercises restart, freeze, retention, and unavailable-DB cases:

```powershell
./.codex/scripts/backend-tests.ps1 -Suite container
```

Use the runner for affected backend lifecycle/integration scenarios and full
health validation. It needs Docker/Compose, repeats the fast phase internally,
and stores results in `artifacts/backend-container-integration/`. Request narrow
sandbox escalation for a blocked Docker-dependent command. Never silently skip
missing infrastructure or describe backend test clients as product UI E2E.

For fixture-specific prerequisites or test boundaries, consult
[container integration](../../docs/integration/container-integration-tests.md)
and only the relevant sections of the
[backend test catalog](../../docs/integration/backend-test-cases.md).

`-Suite all` composes all three suites. `-DryRun` prints commands without
executing them. Run scripts without loading their implementation into context.
