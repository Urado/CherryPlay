param(
    [ValidateSet('web', 'components', 'all')][string]$Project = 'all',
    [string[]]$TestFile = @(),
    [switch]$DryRun
)

$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSScriptRoot 'Checks.psm1') -Force
try {
    exit (Invoke-CheckCommand -Checks @(Get-FrontendTestPlan -Project $Project -TestFile $TestFile) -DryRun:$DryRun)
} catch {
    [Console]::Error.WriteLine($_.Exception.Message)
    exit 1
}
