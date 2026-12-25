# The Mindspark picture on the desktop: starts it if it isn't running, waits until it answers, and opens the browser.
param([Parameter(Mandatory)][string]$Root, [switch]$NoBrowser, [int]$WaitSeconds = 120)
. (Join-Path $PSScriptRoot 'common.ps1')

function Tell([string]$Text) {
  if ($NoBrowser) { Write-Host $Text; return }
  Add-Type -AssemblyName PresentationFramework
  [void][Windows.MessageBox]::Show($Text, 'Mindspark')
}

$setup = Read-Setup $Root
if (-not $setup) { Tell 'Mindspark is not set up on this computer. Ask for help.'; exit 1 }
$port = [int]$setup.port
$answer = Get-Answer $port
if ($answer -eq 'other') { Tell "Another program is using the place Mindspark needs (port $port). Restart the computer and try again."; exit 1 }
if (-not $answer) {
  if ($setup.kind -eq 'laptop') { Start-Hidden (Split-Path $PSScriptRoot) }
  # A server is started by Windows, which may still be busy with it.
  if (-not (Wait-Answer $port $WaitSeconds)) {
    Tell $(if ($setup.kind -eq 'laptop') { 'Mindspark did not start. Restart the computer and try again. If it still does not, ask for help.' } else { 'Mindspark is not running. In the Start menu, choose Mindspark, then "Stop or start Mindspark".' })
    exit 1
  }
}
$address = if ($port -eq 80) { 'http://localhost' } else { "http://localhost:$port" }
if ($NoBrowser) { Write-Host $address } else { Start-Process $address }
