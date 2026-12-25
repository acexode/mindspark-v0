# Sets Mindspark up on this computer, or brings it up to date. Started by "Set up Mindspark.cmd".
# Every place it writes to is a parameter, and -ShowSystemSteps prints what needs an administrator instead of doing it,
# so the whole of it can be tried in an ordinary folder.
param(
  [ValidateSet('', 'laptop', 'server')][string]$Kind = '',
  [string]$Package = (Split-Path $PSScriptRoot),
  [string]$Root = '',
  # The laptops set up before this package existed (windows\install.bat).
  [string]$OldApp = '',
  [string]$DesktopFolder = '',
  [string]$StartMenuFolder = '',
  [int]$Port = 0,
  [int]$WaitSeconds = 180,
  [switch]$ShowSystemSteps,
  # Asks nothing, opens nothing.
  [switch]$Quiet
)
. (Join-Path $PSScriptRoot 'common.ps1')

function Say([string]$Text) { Write-Host $Text }
function Step([string]$Text) { Write-Host "  $Text" }

$machineRoot = Join-Path $env:ProgramData 'Mindspark'
$from = Join-Path $Package 'program'
if (-not (Test-Path -LiteralPath (Join-Path $from 'node\node.exe'))) { throw 'This folder is not complete. Copy the whole Mindspark folder again.' }
$new = Get-Content -LiteralPath (Join-Path $from 'app\build.json') -Raw | ConvertFrom-Json

# ---------------------------------------------------------------- one question
$known = if ($Root) { Read-Setup $Root } else { Read-Setup $machineRoot }
if (-not $known -and -not $Root) { $known = Read-Setup (Join-Path $env:LOCALAPPDATA 'Mindspark') }
if ($known) {
  if ($Kind -and $Kind -ne $known.kind) { throw "Mindspark is on this computer already, as a $($known.kind). Remove it first if you want to change that." }
  $Kind = $known.kind
}
if (-not $Kind) {
  Say ''
  Say 'What is this computer for?'
  Say ''
  Say '  1   One student''s laptop'
  Say '  2   A server for the school: this computer stays on, and everyone uses Mindspark over the school''s Wi-Fi'
  Say ''
  do { $answer = (Read-Host 'Type 1 or 2 and press Enter').Trim() } until ($answer -eq '1' -or $answer -eq '2')
  $Kind = if ($answer -eq '2') { 'server' } else { 'laptop' }
}
$server = $Kind -eq 'server'

# ---------------------------------------------------------------- where
$chosenRoot = [bool]$Root
if (-not $Root) {
  $mine = Join-Path $env:LOCALAPPDATA 'Mindspark'
  # A laptop with nothing of ours on it yet needs no administrator: it goes in the student's own folder.
  $Root = if ($server -or (Test-Path -LiteralPath (Join-Path $machineRoot 'app')) -or (Read-Setup $machineRoot)) { $machineRoot } else { $mine }
}
$Root = [IO.Path]::GetFullPath($Root)
$forMachine = $server -or $Root.StartsWith([IO.Path]::GetFullPath($env:ProgramData), [StringComparison]::OrdinalIgnoreCase)
if (-not $OldApp) { $OldApp = Join-Path $Root 'app' }

if ($forMachine -and -not (Test-Admin) -and -not $ShowSystemSteps) {
  Say ''
  Say 'Windows will ask whether to let this make changes. Choose Yes.'
  $again = "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Kind $Kind -Root `"$Root`" -OldApp `"$OldApp`""
  if ($DesktopFolder) { $again += " -DesktopFolder `"$DesktopFolder`"" }
  if ($StartMenuFolder) { $again += " -StartMenuFolder `"$StartMenuFolder`"" }
  if ($Port) { $again += " -Port $Port" }
  if ($Quiet) { $again += ' -Quiet' }
  $run = Start-Process $PowerShellExe -ArgumentList $again -Verb RunAs -PassThru -Wait
  exit $run.ExitCode
}
if (-not $DesktopFolder) { $DesktopFolder = [Environment]::GetFolderPath($(if ($forMachine) { 'CommonDesktopDirectory' } else { 'DesktopDirectory' })) }
if (-not $StartMenuFolder) { $StartMenuFolder = Join-Path ([Environment]::GetFolderPath($(if ($forMachine) { 'CommonPrograms' } else { 'Programs' }))) 'Mindspark' }

$program = Join-Path $Root 'program'
$previous = Join-Path $Root 'program.previous'
$incoming = Join-Path $Root 'program.new'
$data = Join-Path $Root 'data'
$dataBefore = Join-Path $Root 'data.previous'
$copies = Join-Path $Root 'copies'
$logs = Join-Path $Root 'logs'
$settings = Join-Path $Root 'settings.env'
$setupFile = Join-Path $Root 'mindspark.json'

$systemSteps = New-Object Collections.Generic.List[string]
# Something only an administrator may do: done, or with -ShowSystemSteps written down and left.
function Invoke-SystemStep([string]$What, [scriptblock]$Do) {
  if ($ShowSystemSteps) { $systemSteps.Add($What); return }
  Step $What
  & $Do
}

function Start-Program {
  if ($server -and -not $ShowSystemSteps) { Start-ScheduledTask -TaskName $TaskName } else { Start-Hidden $program }
}
function Stop-Program {
  Stop-Mindspark $program
  if ($server -and -not $ShowSystemSteps -and (Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue)) { Stop-ScheduledTask -TaskName $TaskName }
}

$updating = Test-Path -LiteralPath $program
$moving = -not $updating -and (Test-Path -LiteralPath (Join-Path $OldApp 'package.json'))
Say ''
Say $(if ($updating -or $moving) { "Bringing Mindspark up to date (version $($new.version))." } else { "Setting Mindspark up (version $($new.version))." })

# ---------------------------------------------------------------- the port
if (-not $Port) { $Port = if ($known) { [int]$known.port } elseif ($server) { 80 } else { 3000 } }
$chosenPort = $PSBoundParameters.ContainsKey('Port')
if ($updating) { Step 'Stopping Mindspark'; Stop-Program }
if ($server -and -not $known -and -not $chosenPort -and -not (Test-PortFree 80)) { $Port = 3000 }
for ($i = 0; -not (Test-PortFree $Port); $i++) {
  $who = Get-Answer $Port
  if ($Quiet -or $i -ge 5) { throw "Something else on this computer is using port $Port. Close it and run this again." }
  if ($who -and $who -ne 'other') { Say ''; Say 'Mindspark is open on this computer. Close its black window, and the browser.' }
  else { Say ''; Say "Another program is using the place Mindspark needs (port $Port). Close it if you can." }
  [void](Read-Host 'Then press Enter')
}

# ---------------------------------------------------------------- room
$need = (Get-FolderSize $from) + 2 * (Get-FolderSize $data) + 500MB
if ($moving) { $need += Get-FolderSize (Join-Path $OldApp '.dev-data') }
$drive = New-Object IO.DriveInfo([IO.Path]::GetPathRoot($Root))
if ($drive.AvailableFreeSpace -lt $need) { throw ("There is not enough room on this computer. Mindspark needs {0:N1} GB free; there is {1:N1} GB." -f ($need / 1GB), ($drive.AvailableFreeSpace / 1GB)) }

foreach ($folder in @($Root, $logs)) { [void](New-Item -ItemType Directory -Path $folder -Force) }

# ---------------------------------------------------------------- the new version beside the old one
Step 'Copying Mindspark (a minute or two)'
Remove-Folder $incoming
Copy-Folder $from $incoming

$movedOver = $false
$swapped = $false
$copiedOld = $false
try {
  # ---------------------------------------------------------------- the students' work
  if ($updating -and (Test-Path -LiteralPath $data)) {
    Step 'Making a safety copy of everyone''s work'
    if ($server) {
      & (Join-Path $program 'node\node.exe') (Join-Path $program 'tools\school.cjs') copy | ForEach-Object { Step $_ }
      # The whole folder is copied next, so there is a way back even without it.
      if ($LASTEXITCODE -ne 0) { Step 'That did not work, so the whole folder is kept instead' }
    }
    Remove-Folder $dataBefore
    Copy-Folder $data $dataBefore
    $movedOver = $true
  }
  if ($moving -and -not (Test-Path -LiteralPath $data)) {
    $old = Join-Path $OldApp '.dev-data'
    if (Test-Path -LiteralPath $old) {
      if ($server) { throw 'This computer is a student''s laptop with work on it. Set it up as a laptop, or use another computer as the server.' }
      Step 'Bringing over the student''s work'
      $copiedOld = $true
      Copy-Folder $old $data
    }
    # Their own choices, such as an online tutor's key. It stays on this computer.
    $oldSettings = Join-Path $OldApp '.env.local'
    if ((Test-Path -LiteralPath $oldSettings) -and -not (Test-Path -LiteralPath $settings)) { Copy-Item -LiteralPath $oldSettings -Destination $settings }
    $venv = Join-Path $OldApp 'drafting\.venv'
    if ((Test-Path -LiteralPath $venv) -and -not (Test-Path -LiteralPath (Join-Path $Root 'drafting-venv'))) { Copy-Folder $venv (Join-Path $Root 'drafting-venv') }
  }
  [void](New-Item -ItemType Directory -Path $data -Force)
  if ($server) { [void](New-Item -ItemType Directory -Path $copies -Force) }
  if (-not (Test-Path -LiteralPath $settings)) {
    Set-Content -LiteralPath $settings -Encoding ascii -Value "# Settings for this computer, one on each line, as NAME=value. Keep this file private.`r`n# For an online AI tutor: OPENAI_API_KEY=..."
  }

  # ---------------------------------------------------------------- swap
  Remove-Folder $previous
  if ($updating) { Move-Folder $program $previous }
  $swapped = $true
  Move-Folder $incoming $program
  Set-Content -LiteralPath $setupFile -Encoding ascii -Value (ConvertTo-Json ([ordered]@{ kind = $Kind; port = $Port }))

  # ---------------------------------------------------------------- what needs an administrator
  if ($forMachine) {
    # By number, because the names are translated in other languages: Administrators, SYSTEM, LOCAL SERVICE, Users.
    if ($server) {
      Invoke-SystemStep "Letting only administrators and the server itself open $Root" {
        & "$System32\icacls.exe" $Root /inheritance:r /grant:r '*S-1-5-32-544:(OI)(CI)F' '*S-1-5-18:(OI)(CI)F' '*S-1-5-19:(OI)(CI)RX' | Out-Null
        if ($LASTEXITCODE -ne 0) { throw 'Windows did not allow the change of permissions.' }
        foreach ($folder in @($data, $copies, $logs)) { & "$System32\icacls.exe" $folder /grant '*S-1-5-19:(OI)(CI)M' | Out-Null }
      }
      Invoke-SystemStep "Starting Mindspark with Windows, before anybody logs in (scheduled task `"$TaskName`", as LOCAL SERVICE)" {
        $action = New-ScheduledTaskAction -Execute (Join-Path $program 'node\node.exe') -Argument ('"' + (Join-Path $program 'tools\run.cjs') + '"') -WorkingDirectory $program
        $when = New-ScheduledTaskTrigger -AtStartup
        $who = New-ScheduledTaskPrincipal -UserId 'S-1-5-19' -LogonType ServiceAccount
        $how = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1)
        [void](Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $when -Principal $who -Settings $how -Description 'Keeps Mindspark running for the school.' -Force)
      }
      Invoke-SystemStep "Letting the school's phones and computers reach it: port $Port, private networks only (firewall rule `"$FirewallName`")" {
        Get-NetFirewallRule -DisplayName $FirewallName -ErrorAction SilentlyContinue | Remove-NetFirewallRule
        [void](New-NetFirewallRule -DisplayName $FirewallName -Direction Inbound -Action Allow -Protocol TCP -LocalPort $Port -Program (Join-Path $program 'node\node.exe') -Profile Private)
      }
      Invoke-SystemStep 'Keeping this computer awake while it is plugged in (powercfg)' {
        & "$System32\powercfg.exe" /change standby-timeout-ac 0
        & "$System32\powercfg.exe" /change hibernate-timeout-ac 0
      }
    } else {
      Invoke-SystemStep "Letting students use Mindspark but not change its files ($Root)" {
        & "$System32\icacls.exe" $Root /inheritance:r /grant:r '*S-1-5-32-544:(OI)(CI)F' '*S-1-5-18:(OI)(CI)F' '*S-1-5-32-545:(OI)(CI)RX' | Out-Null
        if ($LASTEXITCODE -ne 0) { throw 'Windows did not allow the change of permissions.' }
        foreach ($folder in @($data, $logs)) { & "$System32\icacls.exe" $folder /grant '*S-1-5-32-545:(OI)(CI)M' | Out-Null }
        & "$System32\attrib.exe" +h +s $Root
      }
    }
  }

  # ---------------------------------------------------------------- does it start?
  Step 'Starting it'
  Start-Program
  $answer = Wait-Answer $Port $WaitSeconds
  if (-not $answer) { throw 'The new version did not start.' }
  if ($answer.version -ne $new.version) { throw 'A different version of Mindspark answered.' }
} catch {
  $problem = $_.Exception.Message
  Say ''
  Say "That did not work: $problem"
  Copy-Item -LiteralPath (Join-Path $logs 'mindspark.log') -Destination (Join-Path $logs 'mindspark-failed-set-up.log') -Force -ErrorAction SilentlyContinue
  if ($swapped) {
    Say 'Putting everything back as it was.'
    Stop-Program
    Remove-Folder $program
    if (Test-Path -LiteralPath $previous) { Move-Folder $previous $program }
    if ($movedOver) { Remove-Folder $data; Move-Folder $dataBefore $data }
  }
  if ($updating) {
    Start-Program
    if (Wait-Answer $Port $WaitSeconds) { Say 'The version you had is running again. Nobody''s work was lost.' } else { Say 'The version you had did not start either. Restart the computer.' }
  }
  if (-not $updating) {
    if ($copiedOld) { Remove-Folder $data }
    Remove-Item -LiteralPath $setupFile -Force -ErrorAction SilentlyContinue
    if ($server -and -not $ShowSystemSteps) { Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue }
    if ($moving) { Say 'The Mindspark that was here before has not been changed.' }
  }
  Remove-Folder $incoming
  Say "What it wrote is in $logs."
  if (-not $Quiet) { [void](Read-Host 'Press Enter to close') }
  exit 1
}

# ---------------------------------------------------------------- the old layout, now that the new one runs
if ($moving) {
  $keep = Join-Path $Root 'data.from-before'
  if ((Test-Path -LiteralPath (Join-Path $OldApp '.dev-data')) -and -not (Test-Path -LiteralPath $keep)) { Move-Folder (Join-Path $OldApp '.dev-data') $keep }
  Step 'Removing the old version'
  Remove-Folder $OldApp
  Remove-Item -LiteralPath (Join-Path $DesktopFolder 'Mindspark.bat') -Force -ErrorAction SilentlyContinue
}

# ---------------------------------------------------------------- shortcuts
$icon = Join-Path $program 'mindspark.ico'
$scripts = Join-Path $program 'setup'
function Add-Shortcut([string]$Folder, [string]$Name, [string]$Script, [string]$About, [string]$More = '') {
  New-Shortcut (Join-Path $Folder "$Name.lnk") $PowerShellExe "-NoProfile -ExecutionPolicy Bypass $(if (-not $More) { '-WindowStyle Hidden ' })-File `"$(Join-Path $scripts $Script)`" -Root `"$Root`"$More" $icon $About
}
Add-Shortcut $DesktopFolder 'Mindspark' 'open.ps1' 'Open Mindspark'
Add-Shortcut $StartMenuFolder 'Mindspark' 'open.ps1' 'Open Mindspark'
if ($server) {
  Add-Shortcut $StartMenuFolder 'Put back a safety copy' 'school.ps1' 'Go back to how the school''s work was on another day' ' -Job restore'
  Add-Shortcut $StartMenuFolder 'New password for a member of staff' 'school.ps1' 'For a teacher or an administrator who forgot theirs' ' -Job password'
  Add-Shortcut $StartMenuFolder 'Stop or start Mindspark' 'school.ps1' 'Stop the server, or start it again' ' -Job switch'
} else {
  Add-Shortcut $StartMenuFolder 'Stop Mindspark' 'stop.ps1' 'Stop Mindspark until you next open it'
}
Add-Shortcut $StartMenuFolder 'Remove Mindspark' 'uninstall.ps1' 'Take Mindspark off this computer' " -DesktopFolder `"$DesktopFolder`" -StartMenuFolder `"$StartMenuFolder`""

Say ''
if ($ShowSystemSteps -and $systemSteps.Count) {
  Say 'NOT done, because of -ShowSystemSteps. These need an administrator:'
  $systemSteps | ForEach-Object { Say "  - $_" }
  Say ''
}
if ($server) {
  # Only networks with a router: Windows also lists made-up ones of its own.
  $routed = @(Get-NetIPConfiguration -ErrorAction SilentlyContinue | Where-Object { $_.IPv4DefaultGateway } | ForEach-Object { $_.InterfaceIndex })
  $wifi = @(Get-NetConnectionProfile -ErrorAction SilentlyContinue | Where-Object { $_.NetworkCategory -eq 'Public' -and $routed -contains $_.InterfaceIndex })
  if ($wifi.Count) {
    Say "One more thing. Windows treats `"$($wifi[0].Name)`" as a public network, so phones can't reach this computer yet."
    Say 'Open Settings, Network and internet, choose that network, and set it to Private.'
    Say ''
  }
  Say 'Mindspark is running. It starts by itself whenever this computer is on.'
  Say $(if ($updating) { 'Everybody''s work is where it was.' } else { 'Your browser opens now, to give the school its name and make the first administrator.' })
} else {
  Say 'Mindspark is ready. Open it with the Mindspark picture on the desktop.'
}
if (-not $Quiet) {
  Start-Process $(if ($Port -eq 80) { 'http://localhost' } else { "http://localhost:$Port" })
  [void](Read-Host 'Press Enter to close')
}
