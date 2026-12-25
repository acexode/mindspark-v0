param([Parameter(Mandatory)][string]$Root)
. (Join-Path $PSScriptRoot 'common.ps1')
Stop-Mindspark (Split-Path $PSScriptRoot)
