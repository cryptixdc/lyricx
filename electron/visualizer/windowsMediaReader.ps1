# Persistent Windows SMTC (GlobalSystemMediaTransportControls) session reader for LYRICX Visualizer.
# Outputs one compact JSON line per poll interval to stdout so Electron reads Spotify / media sessions
# without respawning PowerShell on every tick.

$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType=WindowsRuntime]
$null = [Windows.Storage.Streams.DataReader, Windows.Storage.Streams, ContentType=WindowsRuntime]

$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
})[0]

function Await-WinRt {
    param($WinRtTask, [Type]$ResultType)
    $netTask = $asTaskGeneric.MakeGenericMethod($ResultType).Invoke($null, @($WinRtTask))
    $netTask.GetAwaiter().GetResult()
}

function Read-ThumbnailDataUrl {
    param($ThumbRef)
    if ($null -eq $ThumbRef) { return $null }
    try {
        $stream = Await-WinRt ($ThumbRef.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
        if ($null -eq $stream -or $stream.Size -le 0 -or $stream.Size -gt 4194304) {
            if ($stream) { $stream.Dispose() }
            return $null
        }
        $size = [uint32]$stream.Size
        $reader = [Windows.Storage.Streams.DataReader]::new($stream.GetInputStreamAt(0))
        $bytesLoaded = Await-WinRt ($reader.LoadAsync($size)) ([uint32])
        $bytes = [byte[]]::new($bytesLoaded)
        $reader.ReadBytes($bytes)
        $contentType = if ($stream.ContentType) { $stream.ContentType } else { 'image/jpeg' }
        $reader.Dispose()
        $stream.Dispose()
        return "data:$contentType;base64," + [Convert]::ToBase64String($bytes)
    } catch {
        return $null
    }
}

$manager = Await-WinRt ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
$lastThumbKey = ''
$lastThumbDataUrl = $null

while ($true) {
    try {
        $sessions = @($manager.GetSessions())
        $selected = $null

        # Prefer Spotify (desktop or Microsoft Store package) whenever present.
        foreach ($s in $sessions) {
            $appId = [string]$s.SourceAppUserModelId
            if ($appId -match 'spotify') {
                $selected = $s
                break
            }
        }

        # Otherwise fall back to the active/playing current session.
        if ($null -eq $selected) {
            $current = $manager.GetCurrentSession()
            if ($null -ne $current) {
                $selected = $current
            } elseif ($sessions.Count -gt 0) {
                $selected = $sessions[0]
            }
        }

        if ($null -eq $selected) {
            Write-Output '{"active":false}'
        } else {
            $pb = $selected.GetPlaybackInfo()
            $tl = $selected.GetTimelineProperties()
            $props = Await-WinRt ($selected.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
            $title = if ($props -and $props.Title) { [string]$props.Title } else { '' }
            $artist = if ($props -and $props.Artist) { [string]$props.Artist } else { '' }
            $album = if ($props -and $props.AlbumTitle) { [string]$props.AlbumTitle } else { '' }
            $isPlaying = ($null -ne $pb -and [string]$pb.PlaybackStatus -eq 'Playing')

            $posMs = if ($tl) { [math]::Max(0, [math]::Floor($tl.Position.TotalMilliseconds)) } else { 0 }
            $durMs = if ($tl) { [math]::Max(0, [math]::Floor($tl.EndTime.TotalMilliseconds)) } else { 0 }

            # Extrapolate from LastUpdatedTime when playing because Spotify updates SMTC Position lazily.
            if ($isPlaying -and $tl -and $tl.LastUpdatedTime.Year -gt 2000) {
                $elapsedMs = ([DateTimeOffset]::UtcNow - $tl.LastUpdatedTime.ToUniversalTime()).TotalMilliseconds
                if ($elapsedMs -gt 0 -and $elapsedMs -lt 600000) {
                    $posMs = [math]::Floor($posMs + $elapsedMs)
                }
            }
            if ($durMs -gt 0 -and $posMs -gt $durMs) {
                $posMs = $durMs
            }

            $thumbKey = "$artist|$title|$album"
            if ($thumbKey -ne $lastThumbKey) {
                $lastThumbKey = $thumbKey
                $lastThumbDataUrl = if ($props -and ($title -or $artist)) { Read-ThumbnailDataUrl $props.Thumbnail } else { $null }
            }

            $payload = @{
                active = [bool]($title -or $artist)
                appId = [string]$selected.SourceAppUserModelId
                title = $title
                artist = $artist
                album = $album
                durationMs = $durMs
                progressMs = $posMs
                playing = $isPlaying
                coverUrl = $lastThumbDataUrl
            } | ConvertTo-Json -Compress
            Write-Output $payload
        }
    } catch {
        Write-Output '{"active":false}'
    }
    Start-Sleep -Milliseconds 450
}
