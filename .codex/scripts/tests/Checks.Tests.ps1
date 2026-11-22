$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSScriptRoot '../Checks.psm1') -Force

function Assert-True {
    param([bool]$Condition, [string]$Message)
    if (-not $Condition) { throw $Message }
}

function Assert-Throws {
    param([scriptblock]$Action)
    $thrown = $false
    try { & $Action | Out-Null } catch { $thrown = $true }
    Assert-True $thrown 'Expected an error before executing commands.'
}

$cases = [ordered]@{
    'Backend focus preserves CI exclusions' = {
        $plan = @(Get-BackendTestPlan -Suite fast -Filter StreamingServiceRegressionTests)
        $check = $plan | Where-Object Id -eq 'backend-fast'
        Assert-True ($null -ne $check) 'Backend fast check missing.'
        $filter = $check.Arguments[[array]::IndexOf($check.Arguments, '--filter') + 1]
        Assert-True ($filter.Contains('Category!=IntegrationDb') -and $filter.Contains('Category!=ContainerRetentionVerify')) 'Fast exclusions lost.'
        Assert-True ($filter.Contains('FullyQualifiedName~StreamingServiceRegressionTests')) 'Fixture selection lost.'
        Assert-True (-not ($plan | Where-Object { $_.Id -in @('backend-db', 'backend-container') })) 'Focused run included integration suites.'
    }
    'Frontend focused selection avoids a full package run' = {
        $plan = @(Get-FrontendTestPlan -Project web -TestFile 'src/utils/apiFetch.test.ts')
        Assert-True ($plan.Count -eq 1) 'Expected one focused check.'
        Assert-True (($plan[0].Arguments -join '|') -eq 'run|test:unit|--|src/utils/apiFetch.test.ts') 'Wrong focused Vitest command.'
        Assert-Throws { Get-FrontendTestPlan -Project all -TestFile 'src/example.test.ts' }
    }
    'Desktop separates Jest selection and Node contract' = {
        $plan = @(Get-DesktopTestPlan -TestFile 'tests/desktopUpdateService.test.ts' -Contract)
        Assert-True ($plan.Count -eq 2) 'Desktop contract was not selected separately.'
        Assert-True ($plan[0].Arguments -contains '--runInBand') 'Jest resource limit missing.'
        Assert-True ($plan[0].Arguments -contains '--runTestsByPath') 'Jest file selection missing.'
        Assert-True ($plan[1].Arguments -contains 'CherryPlayList/tests/releaseWorkflowContract.test.mjs') 'Node workflow check missing.'
    }
    'Failures block dependents but permit independent checks' = {
        $visited = [Collections.Generic.List[string]]::new()
        $checks = @(
            (New-Check -Id restore -Command probe -Arguments @()),
            (New-Check -Id build -Command probe -Arguments @() -DependsOn restore),
            (New-Check -Id independent -Command probe -Arguments @())
        )
        $result = @(Invoke-CheckPlan -Checks $checks -Quiet -Execute {
            param($check)
            $visited.Add($check.Id)
            @{ Code = $(if ($check.Id -eq 'restore') { 1 } else { 0 }); Output = '' }
        })
        Assert-True (($visited -join '|') -eq 'restore|independent') 'Dependent execution was not blocked.'
        Assert-True (($result.Status -join '|') -eq 'failed|not-run|passed') 'Incorrect check statuses.'
    }
    'Invalid dependencies execute nothing' = {
        $visited = [Collections.Generic.List[string]]::new()
        Assert-Throws { Invoke-CheckPlan -Checks @((New-Check -Id test -Command probe -Arguments @() -DependsOn missing)) -Quiet -Execute { $visited.Add('called'); @{ Code = 0; Output = '' } } }
        Assert-True ($visited.Count -eq 0) 'Invalid plan started a command.'
    }
    'An empty backend selection cannot pass' = {
        $result = @(Invoke-CheckPlan -Checks @((New-Check -Id backend-fast -Command probe -Arguments @() -RequireTests)) -Quiet -Execute {
            @{ Code = 0; Output = 'No test matches the given testcase filter.' }
        })
        Assert-True ($result.Count -eq 1 -and $result[0].Status -eq 'failed') 'Empty selection passed.'
    }
    'Health composes all areas and keeps install/images opt-in' = {
        $plan = @(Get-HealthCheckPlan)
        foreach ($id in @('backend-fast', 'backend-db', 'backend-container', 'components-tests', 'web-tests', 'desktop-tests', 'desktop-contract')) {
            Assert-True ($plan.Id -contains $id) "Missing health check: $id"
        }
        Assert-True (-not ($plan | Where-Object { $_.Arguments -contains 'ci' -or $_.Id -like 'image-*' })) 'An optional action was selected by default.'
        $prepared = @(Get-HealthCheckPlan -Install -Docker)
        Assert-True (($prepared | Where-Object Id -eq 'web-install').DependsOn -contains 'components-build') 'Consumer install precedes its dependency build.'
        Assert-True ($prepared.Id -contains 'image-server') 'Requested image build missing.'
        Assert-True (-not ($prepared | Where-Object { $_.Arguments -contains 'lint:fix' -or $_.Arguments -contains 'install' })) 'Health check mutates source or falls back to npm install.'
        $results = @(Invoke-CheckPlan -Checks $prepared -Quiet -Execute { @{ Code = 0; Output = 'Tests selected.' } })
        Assert-True ($results.Count -eq $prepared.Count -and -not ($results | Where-Object Status -ne 'passed')) 'Full plan has invalid dependencies.'
    }
    'TypeScript checks reject empty/outside selections and fix mode' = {
        Assert-Throws { Get-TypeScriptCheckPlan -File @() }
        Assert-Throws { Get-TypeScriptCheckPlan -File '../outside.ts' }
        $plan = @(Get-TypeScriptCheckPlan -File 'CherryPlayWeb/src/utils/apiFetch.test.ts')
        Assert-True ($null -ne ($plan | Where-Object { $_.Arguments -contains 'eslint' })) 'ESLint missing.'
        Assert-True ($null -ne ($plan | Where-Object { $_.Arguments -contains 'prettier' })) 'Prettier missing.'
        Assert-True (-not ($plan | Where-Object { $_.Arguments -contains '--fix' -or $_.Arguments -contains '--write' })) 'Unexpected source mutation.'
    }
    'Workflow-only selection does not run all desktop tests' = {
        $plan = @(Get-DesktopTestPlan -ContractOnly)
        Assert-True ($plan.Count -eq 1 -and $plan[0].Id -eq 'desktop-contract') 'Workflow-only selection ran Jest.'
    }
    'Native failures preserve exit status and a readable log' = {
        $hostExecutable = (Get-Process -Id $PID).Path
        $check = New-Check -Id native-failure-probe -Command $hostExecutable -Arguments @('-NoProfile', '-Command', "[Console]::Out.WriteLine('check-runner-probe'); exit 7")
        $result = @(Invoke-CheckPlan -Checks @($check) -Quiet)
        Assert-True ($result[0].Status -eq 'failed') 'A native exit code was lost.'
        Assert-True ($result[0].Detail.Contains('check-runner-probe')) 'Native output was not captured.'
        Assert-True (Test-Path -LiteralPath $result[0].Log) 'Native log missing.'
    }
    'npm dispatch preserves a successful native result' = {
        $check = New-Check -Id npm-version-probe -Command npm -Arguments '--version'
        $result = @(Invoke-CheckPlan -Checks @($check) -Quiet)
        Assert-True ($result[0].Status -eq 'passed') 'npm launcher failed.'
        Assert-True ([IO.File]::ReadAllText($result[0].Log) -match '\d+\.\d+\.\d+') 'npm version output missing.'
    }
    'Backend exclusions match the current CI filter' = {
        $root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../..'))
        $check = @(Get-BackendTestPlan -Suite fast) | Where-Object Id -eq 'backend-fast'
        $filter = $check.Arguments[[array]::IndexOf($check.Arguments, '--filter') + 1]
        Assert-True ([IO.File]::ReadAllText((Join-Path $root '.github/workflows/tests.yml')).Contains($filter)) 'Backend filter drifted from CI.'
    }
    'Dry-run entrypoints work outside the repository' = {
        $hostExecutable = (Get-Process -Id $PID).Path
        $scriptPath = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../backend-tests.ps1'))
        Push-Location -LiteralPath ([IO.Path]::GetTempPath())
        try {
            $outputText = & $hostExecutable -NoProfile -File $scriptPath -Suite fast -DryRun
            Assert-True ($LASTEXITCODE -eq 0) 'Dry-run entrypoint failed.'
            $plan = @($outputText | ConvertFrom-Json)
            Assert-True ($plan.Id -contains 'backend-fast') 'Dry-run did not produce the backend plan.'
            Assert-True (-not ($plan | Where-Object { $_.WorkingDirectory -notlike '*CherryPlay*' })) 'Working directory depends on caller.'
        } finally { Pop-Location }
    }
}

$failures = 0
foreach ($case in $cases.GetEnumerator()) {
    try {
        & $case.Value
        Write-Host "PASS: $($case.Key)"
    } catch {
        $failures++
        Write-Host "FAIL: $($case.Key): $($_.Exception.Message)"
    }
}
Write-Host "$($cases.Count - $failures)/$($cases.Count) checks passed."
if ($failures) { exit 1 }
