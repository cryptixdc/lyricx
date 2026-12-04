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

function Select-BestSession {
    param($Manager)
    $sessions = @($Manager.GetSessions())
    if ($sessions.Count -eq 0) { return $null }

    $playingSpotify = $null
    $playingOther = $null
    $pausedSpotify = $null

    foreach ($s in $sessions) {
        if ($null -eq $s) { continue }
        $appId = [string]$s.SourceAppUserModelId
        $pb = $s.GetPlaybackInfo()
        $isPlaying = ($null -ne $pb -and [string]$pb.PlaybackStatus -eq 'Playing')
        $isSpotify = ($appId -match 'spotify')

        if ($isSpotify -and $isPlaying) {
            $playingSpotify = $s
            break
        }
        if ($isPlaying -and $null -eq $playingOther) {
            $playingOther = $s
        } elseif ($isSpotify -and $null -eq $pausedSpotify) {
            $pausedSpotify = $s
        }
    }

    if ($null -ne $playingSpotify) { return $playingSpotify }
    if ($null -ne $playingOther) { return $playingOther }
    if ($null -ne $pausedSpotify) { return $pausedSpotify }

    return $null
}

function Read-SpotifyWindowFallback {
    $procs = @(Get-Process -Name 'Spotify' -ErrorAction SilentlyContinue)
    foreach ($p in $procs) {
        $winTitle = [string]$p.MainWindowTitle
        if (-not $winTitle) { continue }
        if ($winTitle -match '^Spotify(\s+Free|\s+Premium)?$') { continue }
        $sepIdx = $winTitle.IndexOf(' - ')
        if ($sepIdx -gt 0) {
            $artist = $winTitle.Substring(0, $sepIdx).Trim()
            $title = $winTitle.Substring($sepIdx + 3).Trim()
            if ($title -and $artist) {
                return @{
                    active = $true
                    appId = 'Spotify.WindowTitle'
                    title = $title
                    artist = $artist
                    album = ''
                    durationMs = 0
                    progressMs = 0
                    playing = $true
                    coverUrl = $null
                }
            }
        }
    }
    return $null
}

$manager = Await-WinRt ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
$lastThumbKey = ''
$lastThumbDataUrl = $null

while ($true) {
    try {
        $selected = Select-BestSession $manager

        if ($null -eq $selected) {
            $fallback = Read-SpotifyWindowFallback
            if ($null -ne $fallback) {
                Write-Output ($fallback | ConvertTo-Json -Compress)
            } else {
                Write-Output '{"active":false}'
            }
        } else {
            $pb = $selected.GetPlaybackInfo()
            $tl = $selected.GetTimelineProperties()
            $props = Await-WinRt ($selected.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
            $title = if ($props -and $props.Title) { [string]$props.Title } else { '' }
            $artist = if ($props -and $props.Artist) { [string]$props.Artist } else { '' }
            $album = if ($props -and $props.AlbumTitle) { [string]$props.AlbumTitle } else { '' }
            $isPlaying = ($null -ne $pb -and [string]$pb.PlaybackStatus -eq 'Playing')

            $startMs = if ($tl) { $tl.StartTime.TotalMilliseconds } else { 0 }
            $posMs = if ($tl) { [math]::Max(0, [math]::Floor($tl.Position.TotalMilliseconds - $startMs)) } else { 0 }
            $durMs = if ($tl) { [math]::Max(0, [math]::Floor($tl.EndTime.TotalMilliseconds - $startMs)) } else { 0 }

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
