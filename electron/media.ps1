# Pauses / resumes media sessions (browser video) through the Windows media controls.
# media.ps1 -Action status
# media.ps1 -Action pause               -> prints JSON array of keys of the paused sessions
# media.ps1 -Action resume -Keys "a|b"  -> resumes only those sessions
#
# A key is base64 of "app id + title": all Chrome videos share one app id, and a video
# the user paused himself must not start playing after the mission.
param(
    [ValidateSet('status', 'pause', 'resume')]
    [string]$Action = 'status',
    [string]$Keys = ''
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties, Windows.Media.Control, ContentType = WindowsRuntime]

$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
        $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and
        $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
    })[0]

function Await($operation, [Type]$resultType) {
    $task = $asTask.MakeGenericMethod($resultType).Invoke($null, @($operation))
    if (-not $task.Wait(4000)) { throw 'media timeout' }
    $task.Result
}

function Get-Key($session) {
    $title = ''
    try {
        $title = (Await ($session.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])).Title
    }
    catch { }
    [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes("$($session.SourceAppUserModelId)`n$title"))
}

$manager = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
$wanted = @($Keys -split '\|' | Where-Object { $_ })
$wantedApps = @($wanted | ForEach-Object {
        try { ([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($_)) -split "`n")[0] } catch { }
    })
$sessions = @($manager.GetSessions())
$result = @()

# Some pages change their title while paused: with a single session in the app there is nothing to confuse it with.
function Test-Wanted($session) {
    $id = $session.SourceAppUserModelId
    if ($wantedApps -cnotcontains $id) { return $false }
    if (@($sessions | Where-Object { $_.SourceAppUserModelId -ceq $id }).Count -eq 1) { return $true }
    $wanted -ccontains (Get-Key $session)
}

foreach ($session in $sessions) {
    $id = $session.SourceAppUserModelId
    # The trainer's own voice must never be paused.
    if ($id -match 'dimatrainer|dima-trainer|electron') { continue }
    $status = [string]$session.GetPlaybackInfo().PlaybackStatus

    # One stuck session must not prevent the others from being paused.
    try {
        if ($Action -eq 'status') {
            $result += "$id : $status"
        }
        elseif ($Action -eq 'pause' -and $status -eq 'Playing') {
            $key = Get-Key $session
            if (Await ($session.TryPauseAsync()) ([bool])) { $result += $key }
        }
        elseif ($Action -eq 'resume' -and $status -eq 'Paused' -and (Test-Wanted $session)) {
            if (Await ($session.TryPlayAsync()) ([bool])) { $result += $id }
        }
    }
    catch { }
}

ConvertTo-Json -InputObject @($result) -Compress
