# The Start menu's tools for a school's server. They use the school's work, so Mindspark is stopped while they run.
param([Parameter(Mandatory)][string]$Root, [Parameter(Mandatory)][ValidateSet('restore', 'password', 'switch')][string]$Job, [switch]$ShowSystemSteps)
. (Join-Path $PSScriptRoot 'common.ps1')

if (-not (Test-Admin) -and -not $ShowSystemSteps) {
  Start-Process $PowerShellExe -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Root `"$Root`" -Job $Job" -Verb RunAs
  exit
}
$program = Split-Path $PSScriptRoot
$port = [int](Read-Setup $Root).port
function Start-Server {
  if ($ShowSystemSteps) { Start-Hidden $program } else { Start-ScheduledTask -TaskName $TaskName }
  if (Wait-Answer $port 120) { Write-Host "`nMindspark is running." } else { Write-Host "`nMindspark did not start. Restart the computer. If that doesn't help, look in $(Join-Path $Root 'logs')." }
}
function Stop-Server {
  Stop-Mindspark $program
  if (-not $ShowSystemSteps) { Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue }
}

if ($Job -eq 'switch' -and -not (Get-Answer $port)) {
  Write-Host 'Mindspark is not running. Starting it.'
  Start-Server
} elseif ($Job -eq 'switch') {
  if ((Read-Host 'Mindspark is running. Type "stop" and press Enter to stop it for everyone').Trim() -eq 'stop') { Stop-Server; Write-Host 'It has stopped. It starts again when you choose this again, or when the computer restarts.' }
} else {
  if ((Read-Host 'Mindspark stops for everyone while this is done. Type "yes" and press Enter to go on').Trim() -ne 'yes') { exit }
  Stop-Server
  & (Join-Path $program 'node\node.exe') (Join-Path $program 'tools\school.cjs') $Job
  Start-Server
}
[void](Read-Host "`nPress Enter to close")
