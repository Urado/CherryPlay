# Desktop tests

Use for CherryPlayList. Its application tests use Jest with jsdom and the
package's TS transform/mocks; this is not an actual Electron process. Follow
the shared testing contract and test-first guidance. Commands run from the
repository root; existing test files still require explicit permission.

## Focused development checks

Use actual affected files. This existing test is a syntax example:

```powershell
./.codex/scripts/desktop-tests.ps1 -TestFile tests/desktopUpdateService.test.ts
```

Keep `--runInBand` for predictable local resource use. Confirm the selection
found tests. `jest.config.ts` currently discovers tests under `tests/`; do not
assume a new test alongside a source module will be discovered.

## Complete desktop checks

```powershell
./.codex/scripts/desktop-tests.ps1
```

The release workflow contract has a separate Node runner, also used by server
CI; it is not covered by the Jest command. Run it for release/workflow changes
and in full health validation:

```powershell
./.codex/scripts/desktop-tests.ps1 -ContractOnly
```

`-Contract` adds the Node contract to Jest; `-ContractOnly` selects just the
workflow contract. `-DryRun` prints commands without execution.

When Electron/preload/packaging interfaces are affected, also run the applicable
build or packaging check. `npm --prefix CherryPlayList run build:electron`
compiles Electron code and builds the renderer, but does not prove packaged
application behavior. State any remaining manual Electron, IPC, audio, native
AIMP, or platform checks; do not report jsdom coverage as desktop E2E.
