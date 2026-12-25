# Takes Mindspark off this computer. The students' work stays unless the person types that it should go.
param(
  [Parameter(Mandatory)][string]$Root,
  [string]$DesktopFolder = '',
  [string]$StartMenuFolder = '',
  [switch]$ShowSystemSteps,
  # For trying it out: '' asks; 'keep' and 'delete' answer.
  [ValidateSet('', 'keep', 'delete')][string]$Work = ''
)
. (Join-Path $PSScriptRoot 'common.ps1')
$Root = [IO.Path]::GetFullPath($Root)
$setup = Read-Setup $Root
if (-not $setup) { Write-Host "Mindspark is not in $Root."; exit 1 }
$server = $setup.kind -eq 'server'
$forMachine = $server -or $Root.StartsWith([IO.Path]::GetFullPath($env:ProgramData), [StringComparison]::OrdinalIgnoreCase)

if ($forMachine -and -not (Test-Admin) -and -not $ShowSystemSteps) {
  Start-Process $PowerShellExe -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Root `"$Root`" -DesktopFolder `"$DesktopFolder`" -StartMenuFolder `"$StartMenuFolder`"" -Verb RunAs
  exit
}
# This file is inside what it deletes, so it goes on from a copy.
if ($PSScriptRoot.StartsWith($Root, [StringComparison]::OrdinalIgnoreCase)) {
  $aside = Join-Path $env:TEMP "mindspark-remove-$PID"
  [void](New-Item -ItemType Directory -Path $aside -Force)
  Copy-Item -Path (Join-Path $PSScriptRoot '*.ps1') -Destination $aside
  Set-Location $env:TEMP
  $options = @{ Root = $Root; DesktopFolder = $DesktopFolder; StartMenuFolder = $StartMenuFolder; ShowSystemSteps = $ShowSystemSteps; Work = $Work }
  try { & (Join-Path $aside 'uninstall.ps1') @options } finally { Remove-Folder $aside }
  exit
}

Write-Host ''
Write-Host 'This takes Mindspark off this computer.'
if (-not $Work -and (Read-Host 'Type "remove" and press Enter to go on').Trim() -ne 'remove') { exit }

Stop-Mindspark (Join-Path $Root 'program')
if ($server) {
  if ($ShowSystemSteps) {
    Write-Host "NOT done, because of -ShowSystemSteps: removing the scheduled task `"$TaskName`" and the firewall rule `"$FirewallName`"."
  } else {
    Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
    Get-NetFirewallRule -DisplayName $FirewallName -ErrorAction SilentlyContinue | Remove-NetFirewallRule
  }
}
if ($DesktopFolder) { Remove-Item -LiteralPath (Join-Path $DesktopFolder 'Mindspark.lnk') -Force -ErrorAction SilentlyContinue }
if ($StartMenuFolder) { Remove-Folder $StartMenuFolder }
foreach ($name in @('program', 'program.previous', 'program.new', 'drafting-venv')) { Remove-Folder (Join-Path $Root $name) }
Remove-Item -LiteralPath (Join-Path $Root 'mindspark.json') -Force -ErrorAction SilentlyContinue

Write-Host ''
Write-Host 'Mindspark is gone. The students'' work is still here:'
Write-Host "  $Root"
if (-not $Work) {
  Write-Host 'Keep it if you may set Mindspark up again: it is found and used.'
  $Work = if ((Read-Host 'To delete it for ever, type "delete their work". To keep it, press Enter').Trim() -eq 'delete their work') { 'delete' } else { 'keep' }
}
if ($Work -eq 'delete') { Remove-Folder $Root; Write-Host 'Deleted.' } else { Write-Host 'Kept.' }
if ($forMachine -and -not $ShowSystemSteps) { [void](Read-Host 'Press Enter to close') }
