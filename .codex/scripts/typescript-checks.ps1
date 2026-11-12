param([Parameter(Mandatory)][string[]]$File, [switch]$DryRun)

$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSScriptRoot 'Checks.psm1') -Force
try {
    exit (Invoke-CheckCommand -Checks @(Get-TypeScriptCheckPlan -File $File) -DryRun:$DryRun)
} catch {
    [Console]::Error.WriteLine($_.Exception.Message)
    exit 1
}
