$script:RepositoryRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$script:LogDirectory = $null

function New-Check {
    param([string]$Id, [string]$Command, [string[]]$Arguments = @(), [string]$Project,
        [string[]]$DependsOn = @(), [switch]$RequireTests)
    $workingDirectory = $script:RepositoryRoot
    if ($Project) { $workingDirectory = Join-Path $workingDirectory $Project }
    [pscustomobject]@{
        Id = $Id; Command = $Command; Arguments = $Arguments
        WorkingDirectory = $workingDirectory; DependsOn = $DependsOn
        RequireTests = $RequireTests.IsPresent
    }
}

function Get-BackendTestPlan {
    param([string]$Suite = 'fast', [string]$Filter = '')
    if ($Suite -notin @('fast', 'db', 'container', 'all')) { throw "Unknown backend suite: $Suite" }
    if ($Filter -and ($Filter -notmatch '^[\w.+]+$' -or $Suite -in @('container', 'all'))) {
        throw 'Filter must be a fixture/method name fragment, used only with fast or db.'
    }
    $project = 'CherryPlayServer.Tests/CherryPlayServer.Tests.csproj'
    $checks = [Collections.Generic.List[object]]::new()
    if ($Suite -ne 'container') {
        $checks.Add((New-Check -Id backend-restore -Command dotnet -Arguments @('restore', $project)))
        $checks.Add((New-Check -Id backend-build -Command dotnet -Arguments @('build', $project, '--configuration', 'Release', '--no-restore') -DependsOn backend-restore))
    }
    foreach ($category in @('fast', 'db')) {
        if ($Suite -notin @($category, 'all')) { continue }
        $expression = 'Category=IntegrationDb'
        if ($category -eq 'fast') {
            $expression = 'Category!=IntegrationDb&Category!=ContainerIntegration&Category!=ContainerRestartPrepare&Category!=ContainerRestartVerify&Category!=ContainerRestartFreezePrepare&Category!=ContainerRestartFreezeVerify&Category!=ContainerRetentionPrepare&Category!=ContainerRetentionVerify'
        }
        if ($Filter) { $expression = "($expression)&FullyQualifiedName~$Filter" }
        $checks.Add((New-Check -Id "backend-$category" -Command dotnet -Arguments @('test', $project, '--configuration', 'Release', '--no-build', '-p:CherryPlayUseDefaultTestFilter=false', '--filter', $expression) -DependsOn backend-build -RequireTests))
    }
    if ($Suite -in @('container', 'all')) {
        $dependencies = @()
        if ($Suite -eq 'all') { $dependencies = @('backend-build') }
        $checks.Add((New-Check -Id backend-container -Command powershell -Arguments @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'scripts/backend-container-integration.ps1') -DependsOn $dependencies))
    }
    $checks.ToArray()
}

function Get-FrontendTestPlan {
    param([string]$Project = 'all', [string[]]$TestFile = @())
    if ($Project -notin @('web', 'components', 'all')) { throw "Unknown frontend project: $Project" }
    if ($TestFile.Count -and $Project -eq 'all') { throw 'Select web or components when supplying test paths.' }
    foreach ($area in @('components', 'web')) {
        if ($Project -notin @($area, 'all')) { continue }
        $package = 'CherryPlayComponents'
        $arguments = @('test')
        if ($area -eq 'web') {
            $package = 'CherryPlayWeb'
            if ($TestFile.Count) { $arguments = @('run', 'test:unit') }
        }
        if ($TestFile.Count) { $arguments += @('--') + $TestFile }
        New-Check -Id "$area-tests" -Command npm -Arguments $arguments -Project $package -RequireTests
    }
}

function Get-DesktopTestPlan {
    param([string[]]$TestFile = @(), [switch]$Contract, [switch]$ContractOnly)
    if ($ContractOnly -and $TestFile.Count) { throw 'ContractOnly cannot be combined with Jest test paths.' }
    $arguments = @('test', '--', '--runInBand')
    if ($TestFile.Count) { $arguments += @('--runTestsByPath') + $TestFile }
    if (-not $ContractOnly) { New-Check -Id desktop-tests -Command npm -Arguments $arguments -Project CherryPlayList -RequireTests }
    if ($Contract -or $ContractOnly) {
        New-Check -Id desktop-contract -Command node -Arguments @('--test', 'CherryPlayList/tests/releaseWorkflowContract.test.mjs') -RequireTests
    }
}

function Get-HealthCheckPlan {
    param([switch]$Install, [switch]$Docker)
    $checks = [Collections.Generic.List[object]]::new()
    foreach ($check in @(Get-BackendTestPlan -Suite all)) { $checks.Add($check) }
    $checks.Add((New-Check -Id backend-format -Command dotnet -Arguments @('format', 'CherryPlayServer/CherryPlayServer.csproj', '--verify-no-changes', '--verbosity', 'minimal') -DependsOn backend-restore))
    if ($Install) { $checks.Add((New-Check -Id eslint-config-install -Command npm -Arguments ci -Project eslint-config-cherryplay)) }
    foreach ($area in @('components', 'web', 'desktop')) {
        $package = @{ components = 'CherryPlayComponents'; web = 'CherryPlayWeb'; desktop = 'CherryPlayList' }[$area]
        $dependencies = @()
        if ($area -ne 'components') { $dependencies = @('components-build') }
        if ($Install) {
            $installDependencies = $dependencies
            if ($area -eq 'components') { $installDependencies = @('eslint-config-install') }
            $checks.Add((New-Check -Id "$area-install" -Command npm -Arguments ci -Project $package -DependsOn $installDependencies))
            $dependencies = @("$area-install")
        }
        foreach ($scriptName in @('lint', 'stylelint', 'format:check')) {
            $checks.Add((New-Check -Id "$area-$($scriptName.Replace(':', '-'))" -Command npm -Arguments @('run', $scriptName) -Project $package -DependsOn $dependencies))
        }
        $checks.Add((New-Check -Id "$area-audit" -Command npm -Arguments @('audit', '--omit=dev') -Project $package -DependsOn $dependencies))
        $tests = @()
        if ($area -eq 'desktop') { $tests = @(Get-DesktopTestPlan -Contract) }
        else { $tests = @(Get-FrontendTestPlan -Project $area) }
        foreach ($check in $tests) { $check.DependsOn = $dependencies; $checks.Add($check) }
        $build = 'build'
        if ($area -eq 'desktop') { $build = 'build:electron' }
        $checks.Add((New-Check -Id "$area-build" -Command npm -Arguments @('run', $build) -Project $package -DependsOn $dependencies))
    }
    if ($Docker) {
        $checks.Add((New-Check -Id image-server -Command docker -Arguments @('build', '-f', 'CherryPlayServer/Dockerfile', '-t', 'cherryplay-server:test', './CherryPlayServer') -DependsOn backend-build))
        $checks.Add((New-Check -Id image-web -Command docker -Arguments @('build', '-f', 'CherryPlayWeb/Dockerfile', '-t', 'cherryplay-web:test', '.') -DependsOn web-build))
    }
    $checks.ToArray()
}

function Get-TypeScriptCheckPlan {
    param([string[]]$File = @())
    if (-not $File.Count) { throw 'Supply the files changed by this task, relative to the repository root.' }
    $groups = @{}
    $comparison = [StringComparison]::Ordinal
    if ($env:OS -eq 'Windows_NT') { $comparison = [StringComparison]::OrdinalIgnoreCase }
    foreach ($source in @($File | Select-Object -Unique)) {
        $absolute = [IO.Path]::GetFullPath((Join-Path $script:RepositoryRoot $source))
        $project = $null
        foreach ($candidate in @('CherryPlayWeb', 'CherryPlayList', 'CherryPlayComponents')) {
            $directory = Join-Path $script:RepositoryRoot $candidate
            if ($absolute.StartsWith($directory + [IO.Path]::DirectorySeparatorChar, $comparison)) { $project = $candidate; break }
        }
        if (-not $project -or -not (Test-Path -LiteralPath $absolute -PathType Leaf) -or $source -notmatch '\.(?:[cm]?[jt]sx?|css|scss)$') {
            throw "Missing or unsupported source file: $source"
        }
        $current = $absolute
        while ($current.Length -ge $directory.Length) {
            if ((Get-Item -LiteralPath $current -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Linked source path is not supported: $source" }
            if ($current -eq $directory) { break }
            $current = Split-Path -Parent $current
        }
        if (-not $groups.ContainsKey($project)) { $groups[$project] = [Collections.Generic.List[string]]::new() }
        $groups[$project].Add($absolute.Substring($directory.Length + 1))
    }
    foreach ($project in @($groups.Keys | Sort-Object)) {
        $paths = @($groups[$project].ToArray())
        $code = @($paths | Where-Object { $_ -notmatch '\.(css|scss)$' })
        $styles = @($paths | Where-Object { $_ -match '\.(css|scss)$' })
        if ($code.Count) { New-Check -Id "$project-eslint" -Command npx -Arguments (@('--no-install', 'eslint') + $code + @('--max-warnings=0')) -Project $project }
        if ($styles.Count) { New-Check -Id "$project-stylelint" -Command npx -Arguments (@('--no-install', 'stylelint') + $styles + @('--max-warnings=0')) -Project $project }
        New-Check -Id "$project-prettier" -Command npx -Arguments (@('--no-install', 'prettier') + $paths + @('--check')) -Project $project
    }
}

function Invoke-ExternalCheck {
    param($Check)
    $command = $Check.Command
    if ($command -eq 'powershell') {
        $command = Join-Path $PSHOME 'pwsh'
        if ($env:OS -eq 'Windows_NT') {
            $command = Join-Path $PSHOME 'pwsh.exe'
            if (-not (Test-Path -LiteralPath $command)) { $command = Join-Path $PSHOME 'powershell.exe' }
        }
    }
    $null = Get-Command $command -ErrorAction Stop
    if (-not $script:LogDirectory) {
        $parent = Join-Path $script:RepositoryRoot 'artifacts/local-validation'
        $script:LogDirectory = Join-Path $parent ('checks-' + [Guid]::NewGuid().ToString('N'))
        $null = New-Item -ItemType Directory -Path $script:LogDirectory -Force
    }
    $log = Join-Path $script:LogDirectory ($Check.Id + '.log')
    Push-Location -LiteralPath $Check.WorkingDirectory
    try {
        $arguments = @($Check.Arguments)
        $global:LASTEXITCODE = 0
        $PSNativeCommandUseErrorActionPreference = $false
        $ErrorActionPreference = 'Continue'
        & $command @arguments *> $log
        $code = $global:LASTEXITCODE
        @{ Code = $code; Output = [IO.File]::ReadAllText($log); Log = $log }
    } finally {
        Pop-Location
    }
}

function Invoke-CheckPlan {
    param([object[]]$Checks, [scriptblock]$Execute, [switch]$Quiet)
    $declared = @{}
    foreach ($check in $Checks) {
        if ($declared.ContainsKey($check.Id)) { throw "Duplicate check: $($check.Id)" }
        foreach ($dependency in @($check.DependsOn)) {
            if (-not $declared.ContainsKey($dependency)) { throw "Invalid dependency for $($check.Id): $dependency" }
        }
        $declared[$check.Id] = $true
    }
    $outcomes = @{}
    foreach ($check in $Checks) {
        $blocked = @($check.DependsOn | Where-Object { $outcomes[$_].Status -ne 'passed' })
        $outcome = [pscustomobject]@{ Id = $check.Id; Status = 'not-run'; Detail = ''; Log = '' }
        if ($blocked.Count) { $outcome.Detail = 'Blocked by ' + ($blocked -join ', ') }
        else {
            if (-not $Quiet) { Write-Host "running: $($check.Id)" }
            try {
                if ($Execute) { $result = & $Execute $check } else { $result = Invoke-ExternalCheck $check }
                $empty = $check.RequireTests -and $result.Output -match 'no test matches|no tests found|total tests:\s*0\b'
                $outcome.Log = $result.Log
                if ($result.Code -eq 0 -and -not $empty) { $outcome.Status = 'passed' }
                else {
                    $outcome.Status = 'failed'
                    $outcome.Detail = 'No tests selected'
                    if (-not $empty) {
                        $outputText = [string]$result.Output
                        $outcome.Detail = $outputText.Substring([Math]::Max(0, $outputText.Length - 1400))
                    }
                }
            } catch { $outcome.Status = 'failed'; $outcome.Detail = $_.Exception.Message }
        }
        $outcomes[$check.Id] = $outcome
        if (-not $Quiet) {
            Write-Host "$($outcome.Status): $($check.Id) $($outcome.Log)"
            if ($outcome.Detail) { Write-Host $outcome.Detail }
        }
        $outcome
    }
}

function Invoke-CheckCommand {
    param([object[]]$Checks, [switch]$DryRun)
    if (-not $Checks.Count) { throw 'No checks selected.' }
    if ($DryRun) {
        [Console]::Out.WriteLine((ConvertTo-Json -InputObject @($Checks) -Depth 8))
        return 0
    }
    $results = @(Invoke-CheckPlan -Checks $Checks)
    $failed = @($results | Where-Object Status -ne 'passed').Count
    Write-Host "$($results.Count - $failed)/$($results.Count) checks passed."
    if ($failed) { return 1 }
    return 0
}

Export-ModuleMember -Function Get-BackendTestPlan, Get-FrontendTestPlan, Get-DesktopTestPlan, Get-HealthCheckPlan, Get-TypeScriptCheckPlan, Invoke-CheckPlan, Invoke-CheckCommand, New-Check
