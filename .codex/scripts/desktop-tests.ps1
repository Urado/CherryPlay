param([string[]]$TestFile = @(), [switch]$Contract, [switch]$ContractOnly, [switch]$DryRun)

$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSScriptRoot 'Checks.psm1') -Force
try {
    exit (Invoke-CheckCommand -Checks @(Get-DesktopTestPlan -TestFile $TestFile -Contract:$Contract -ContractOnly:$ContractOnly) -DryRun:$DryRun)
} catch {
    [Console]::Error.WriteLine($_.Exception.Message)
    exit 1
}
