param(
    [ValidateSet('fast', 'db', 'container', 'all')][string]$Suite = 'fast',
    [string]$Filter = '',
    [switch]$DryRun
)

$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSScriptRoot 'Checks.psm1') -Force
try {
    exit (Invoke-CheckCommand -Checks @(Get-BackendTestPlan -Suite $Suite -Filter $Filter) -DryRun:$DryRun)
} catch {
    [Console]::Error.WriteLine($_.Exception.Message)
    exit 1
}
