param([switch]$Install, [switch]$Docker, [switch]$DryRun)

$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSScriptRoot 'Checks.psm1') -Force
try {
    exit (Invoke-CheckCommand -Checks @(Get-HealthCheckPlan -Install:$Install -Docker:$Docker) -DryRun:$DryRun)
} catch {
    [Console]::Error.WriteLine($_.Exception.Message)
    exit 1
}
