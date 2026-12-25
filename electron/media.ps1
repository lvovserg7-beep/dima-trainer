# Pauses / resumes media sessions (browser video) through the Windows media controls.
# media.ps1 -Action status
# media.ps1 -Action pause              -> prints JSON array of paused app ids
# media.ps1 -Action resume -Ids "a|b"  -> resumes only those apps
param(
    [ValidateSet('status', 'pause', 'resume')]
    [string]$Action = 'status',
    [string]$Ids = ''
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]

$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
        $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and
        $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
    })[0]

function Await($operation, [Type]$resultType) {
    $task = $asTask.MakeGenericMethod($resultType).Invoke($null, @($operation))
    if (-not $task.Wait(4000)) { throw 'media timeout' }
    $task.Result
}

$manager = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
$wanted = @($Ids -split '\|' | Where-Object { $_ })
$result = @()

foreach ($session in $manager.GetSessions()) {
    $id = $session.SourceAppUserModelId
    $status = [string]$session.GetPlaybackInfo().PlaybackStatus

    if ($Action -eq 'status') {
        $result += "$id : $status"
    }
    elseif ($Action -eq 'pause' -and $status -eq 'Playing') {
        if (Await ($session.TryPauseAsync()) ([bool])) { $result += $id }
    }
    elseif ($Action -eq 'resume' -and $status -eq 'Paused' -and $wanted -contains $id) {
        if (Await ($session.TryPlayAsync()) ([bool])) { $result += $id }
    }
}

ConvertTo-Json -InputObject @($result) -Compress
