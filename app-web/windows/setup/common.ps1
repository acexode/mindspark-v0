# Shared by the set-up, the launcher, the uninstaller and the Start menu tools. Windows PowerShell 5.1, nothing to install.
$ErrorActionPreference = 'Stop'

# By their full address: a computer's PATH can be broken, and this must still work.
$System32 = Join-Path $env:SystemRoot 'System32'

$TaskName = 'Mindspark school server'
$FirewallName = 'Mindspark school server'

function Test-Admin {
  $me = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
  return $me.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

function Read-Setup([string]$Root) {
  $file = Join-Path $Root 'mindspark.json'
  if (-not (Test-Path -LiteralPath $file)) { return $null }
  return Get-Content -LiteralPath $file -Raw | ConvertFrom-Json
}

# What answers at an address: 'mindspark' with its version, 'other' for some other program, or nothing.
function Get-Answer([int]$Port) {
  try {
    $reply = Invoke-RestMethod -Uri "http://127.0.0.1:$Port/api/health" -TimeoutSec 5
    if ($reply.status -eq 'ok' -and $reply.version -and $reply.store) { return $reply }
    return 'other'
  } catch {
    if ($_.Exception.Response) { return 'other' }
    return $null
  }
}

function Test-PortFree([int]$Port) {
  $listener = New-Object Net.Sockets.TcpListener([Net.IPAddress]::Any, $Port)
  $listener.ExclusiveAddressUse = $true
  try { $listener.Start(); return $true } catch { return $false } finally { $listener.Stop() }
}

function Wait-Answer([int]$Port, [int]$Seconds) {
  $until = (Get-Date).AddSeconds($Seconds)
  while ((Get-Date) -lt $until) {
    $answer = Get-Answer $Port
    if ($answer -and $answer -ne 'other') { return $answer }
    Start-Sleep -Milliseconds 500
  }
  return $null
}

function Start-Hidden([string]$Program) {
  $info = New-Object Diagnostics.ProcessStartInfo
  $info.FileName = Join-Path $Program 'node\node.exe'
  $info.Arguments = '"' + (Join-Path $Program 'tools\run.cjs') + '"'
  $info.WorkingDirectory = $Program
  # Through the shell, so that it does not hold on to this window's output and stays when the window closes.
  $info.UseShellExecute = $true
  $info.WindowStyle = 'Hidden'
  [void][Diagnostics.Process]::Start($info)
}

function Stop-Mindspark([string]$Program) {
  $node = Join-Path $Program 'node\node.exe'
  $run = Join-Path $Program 'tools\run.cjs'
  if ((Test-Path -LiteralPath $node) -and (Test-Path -LiteralPath $run)) { & $node $run --stop | Out-Null }
}

# Folders of the app are deeper than old Windows calls allow; robocopy and rd with \\?\ are not troubled by that.
function Copy-Folder([string]$From, [string]$To, [string[]]$Leave = @()) {
  $options = @($From, $To, '/E', '/COPY:DAT', '/DCOPY:T', '/R:3', '/W:2', '/XJ', '/NFL', '/NDL', '/NJH', '/NJS', '/NP')
  if ($Leave.Count) { $options += '/XD'; $options += $Leave }
  & "$System32\robocopy.exe" @options | Out-Null
  if ($LASTEXITCODE -ge 8) { throw "Could not copy $From to $To." }
  $global:LASTEXITCODE = 0
}

function Remove-Folder([string]$Path) {
  if (-not (Test-Path -LiteralPath $Path)) { return }
  $full = [IO.Path]::GetFullPath($Path)
  & "$System32\cmd.exe" /d /c "rd /s /q `"\\?\$full`"" 2>&1 | Out-Null
  if (Test-Path -LiteralPath $full) { throw "Could not delete $full. Restart the computer and try again." }
}

# Somebody's anti-virus often holds a new file for a second or two.
function Move-Folder([string]$From, [string]$To) {
  for ($try = 1; ; $try++) {
    try { [IO.Directory]::Move($From, $To); return } catch { if ($try -ge 20) { throw } ; Start-Sleep -Milliseconds 500 }
  }
}

function Get-FolderSize([string]$Path) {
  if (-not (Test-Path -LiteralPath $Path)) { return 0 }
  $sum = (Get-ChildItem -LiteralPath $Path -Recurse -Force -File -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
  if ($sum) { return $sum } else { return 0 }
}

function New-Shortcut([string]$File, [string]$Target, [string]$Arguments, [string]$Icon, [string]$About) {
  $folder = Split-Path $File
  if (-not (Test-Path -LiteralPath $folder)) { [void](New-Item -ItemType Directory -Path $folder -Force) }
  $link = (New-Object -ComObject WScript.Shell).CreateShortcut($File)
  $link.TargetPath = $Target
  $link.Arguments = $Arguments
  $link.IconLocation = $Icon
  $link.Description = $About
  # Minimised, so no black window flashes up before it hides itself.
  $link.WindowStyle = 7
  $link.Save()
}

$PowerShellExe = Join-Path $System32 'WindowsPowerShell\v1.0\powershell.exe'
