// LYRICX Visualizer desktop host — follows Spotify/system media in the background and fetches lyrics.
const { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, Tray } = require('electron');
const { execFile, spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const { createExternalUrlOpener } = require('../externalUrlPolicy.cjs');

const openExternalUrl = createExternalUrlOpener({
    onBlocked: (url) => log('Blocked unsafe external URL:', url),
});

const WS_URL = process.env.LYRICX_VIS_WS_URL || 'ws://localhost:9863/api/ws/lyric';
const RECONNECT_MS = 2500;
const MAC_LINUX_POLL_MS = 850;
const RELEASES_API_URL = 'https://api.github.com/repos/cryptixdc/lyricx/releases/latest';
const RELEASES_PAGE_URL = 'https://github.com/cryptixdc/lyricx/releases/latest';

function getLyricsUserAgent() {
    const version = typeof app?.getVersion === 'function' ? app.getVersion() : '1.1.0';
    return `LYRICX-Visualizer/${version} (https://github.com/cryptixdc/lyricx)`;
}

let window = null;
let tray = null;
let socket = null;
let reconnectTimer = null;
let nativePollTimer = null;
let windowsReaderProc = null;
let stopped = false;

let wsStatus = 'connecting';
let wsTrack = { title: '', artist: '', album: '', coverUrl: null, durationMs: 0, progressMs: 0, playing: false };
let wsLyrics = null;
let nativeStatus = 'waiting';
let nativeTrack = { title: '', artist: '', album: '', coverUrl: null, durationMs: 0, progressMs: 0, playing: false };
let lastPublishedKey = '';
let lastTraySignature = '';

function log(...parts) {
    console.log('[Visualizer]', ...parts);
}

function send(channel, payload) {
    if (window && !window.isDestroyed()) {
        window.webContents.send(channel, payload);
    }
}

function sendWindowState() {
    if (!window || window.isDestroyed()) return;
    send('vis:window-state', {
        alwaysOnTop: window.isAlwaysOnTop(),
        fullScreen: window.isFullScreen(),
    });
}

function isTrustedVisualizerSender(event) {
    if (!window || window.isDestroyed() || !event || event.sender !== window.webContents) {
        return false;
    }
    return !event.senderFrame || event.senderFrame === window.webContents.mainFrame;
}

function trackKeyOf(track) {
    const artist = String(track?.artist || '').trim().toLowerCase();
    const title = String(track?.title || '').trim().toLowerCase();
    return `${artist}|${title}`.replace(/\s+/g, ' ');
}

function hasTrackInfo(track) {
    return Boolean(track && (track.title || track.artist));
}

function getEffectiveState() {
    if (wsStatus === 'connected' && hasTrackInfo(wsTrack)) {
        return {
            ...wsTrack,
            status: 'connected',
            source: 'now-playing',
        };
    }
    if (hasTrackInfo(nativeTrack)) {
        return {
            ...nativeTrack,
            status: 'connected',
            source: 'system-media',
        };
    }
    return {
        title: '',
        artist: '',
        album: '',
        coverUrl: null,
        durationMs: 0,
        progressMs: 0,
        playing: false,
        status: wsStatus === 'connected' ? 'connected' : nativeStatus,
        source: wsStatus === 'connected' ? 'now-playing' : 'none',
    };
}

function publishTrackUpdate(force = false) {
    const effective = getEffectiveState();
    const signature = JSON.stringify([
        effective.title,
        effective.artist,
        effective.album,
        effective.durationMs,
        Math.floor((effective.progressMs || 0) / 400),
        effective.playing,
        Boolean(effective.coverUrl),
        effective.status,
        effective.source,
    ]);
    if (!force && signature === lastPublishedKey) return;
    lastPublishedKey = signature;
    send('vis:track', effective);
    send('vis:status', effective.status);
    refreshVisualizerTray();
}

function normalizeDuration(value) {
    const numeric = Number(value);
    if (!Number.isFinite(numeric) || numeric <= 0) return 0;
    return numeric < 10000 ? Math.floor(numeric * 1000) : Math.floor(numeric);
}

function applyWsMessage(raw) {
    let payload;
    try {
        payload = JSON.parse(raw);
    } catch (error) {
        log('could not parse now-playing message', error && error.message);
        return;
    }

    const data = payload.data && typeof payload.data === 'object' ? payload.data : {};
    switch (payload.event) {
        case 'Track': {
            const title = typeof data.title === 'string' ? data.title.trim() : '';
            const artist = (typeof data.author === 'string' ? data.author : '').trim();
            const album = typeof data.album === 'string' ? data.album.trim() : '';
            const coverUrl = typeof data.cover === 'string' && data.cover.trim() ? data.cover.trim() : null;
            if (!title && !artist) break;
            const nextKey = trackKeyOf({ title, artist });
            if (wsLyrics && wsLyrics.key !== nextKey) {
                wsLyrics = null;
            }
            wsTrack = {
                ...wsTrack,
                title,
                artist,
                album,
                coverUrl: coverUrl ?? (nextKey === trackKeyOf(wsTrack) ? wsTrack.coverUrl : null),
                durationMs: normalizeDuration(data.duration),
            };
            break;
        }
        case 'PlayerPauseState': {
            const hasSong = data.hasSong !== false;
            if (!hasSong) {
                wsTrack = { title: '', artist: '', album: '', coverUrl: null, durationMs: 0, progressMs: 0, playing: false };
                break;
            }
            const progress = Number(data.seekbarCurrentPosition);
            wsTrack = {
                ...wsTrack,
                playing: !data.isPaused,
                progressMs: Number.isFinite(progress)
                    ? (progress <= wsTrack.durationMs / 1000 + 1 ? Math.floor(progress * 1000) : Math.floor(progress))
                    : (Number(data.statePercent) > 0 && Number(data.statePercent) < 1
                        ? Math.floor(wsTrack.durationMs * Number(data.statePercent))
                        : wsTrack.progressMs),
            };
            break;
        }
        case 'PlayerProgress': {
            const progress = Number(data.progress);
            if (Number.isFinite(progress)) wsTrack.progressMs = Math.max(0, Math.floor(progress));
            break;
        }
        case 'PlayerProgressReplay':
            wsTrack.progressMs = 0;
            break;
        case 'Lyric': {
            const lrc = typeof data.lrc === 'string' ? data.lrc : '';
            const karaokeLyric = typeof data.karaokeLyric === 'string' ? data.karaokeLyric : '';
            const translatedLyric = typeof data.translatedLyric === 'string' ? data.translatedLyric : '';
            const title = typeof data.title === 'string' ? data.title.trim() : wsTrack.title;
            const artist = typeof data.author === 'string' ? data.author.trim() : wsTrack.artist;
            if (lrc.trim() || karaokeLyric.trim()) {
                wsLyrics = {
                    key: trackKeyOf({ title, artist }),
                    syncedLyrics: lrc,
                    karaokeLyric,
                    translatedLyric,
                    plainLyrics: '',
                    title,
                    artist,
                    source: typeof data.source === 'string' ? data.source : 'now-playing',
                };
            }
            break;
        }
        default:
            break;
    }
    publishTrackUpdate();
}

function connectNowPlayingWs() {
    if (stopped || socket) return;
    wsStatus = 'connecting';
    try {
        socket = new WebSocket(WS_URL);
    } catch (error) {
        log('now-playing socket failed', error && error.message);
        scheduleReconnect();
        return;
    }
    socket.onopen = () => {
        wsStatus = 'connected';
        publishTrackUpdate(true);
    };
    socket.onmessage = (event) => applyWsMessage(event.data);
    socket.onerror = () => {
        wsStatus = 'error';
        publishTrackUpdate();
    };
    socket.onclose = () => {
        socket = null;
        wsStatus = 'error';
        if (!stopped) {
            publishTrackUpdate();
            scheduleReconnect();
        }
    };
}

function scheduleReconnect() {
    if (reconnectTimer || stopped) return;
    reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        connectNowPlayingWs();
    }, RECONNECT_MS);
}

function resolveWindowsReaderScriptPath() {
    const sourcePath = path.join(__dirname, 'windowsMediaReader.ps1');
    // External powershell.exe cannot read files inside Electron's app.asar archive, so prefer an
    // unpacked path or mirror the script into userData on the real filesystem.
    const unpackedPath = sourcePath.replace(/app\.asar([\\/])/i, 'app.asar.unpacked$1');
    if (!unpackedPath.toLowerCase().includes('.asar') && fs.existsSync(unpackedPath)) {
        return unpackedPath;
    }
    if (!fs.existsSync(sourcePath)) return null;
    try {
        const targetDir = app.getPath('userData');
        fs.mkdirSync(targetDir, { recursive: true });
        const targetPath = path.join(targetDir, 'windowsMediaReader.ps1');
        const contents = fs.readFileSync(sourcePath, 'utf8');
        fs.writeFileSync(targetPath, contents, 'utf8');
        return targetPath;
    } catch (error) {
        log('failed to stage windowsMediaReader.ps1:', error && error.message);
        return null;
    }
}

function startWindowsMediaReader() {
    if (windowsReaderProc || stopped) return;
    const scriptPath = resolveWindowsReaderScriptPath();
    if (!scriptPath) return;

    try {
        windowsReaderProc = spawn(
            'powershell.exe',
            ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', scriptPath],
            { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }
        );
    } catch (error) {
        log('failed to start Windows SMTC reader:', error && error.message);
        return;
    }

    windowsReaderProc.stderr.setEncoding('utf8');
    windowsReaderProc.stderr.on('data', (chunk) => {
        const msg = String(chunk || '').trim();
        if (msg) log('Windows SMTC reader stderr:', msg);
    });

    let buffer = '';
    windowsReaderProc.stdout.setEncoding('utf8');
    windowsReaderProc.stdout.on('data', (chunk) => {
        buffer += chunk;
        let newlineIdx = buffer.indexOf('\n');
        while (newlineIdx !== -1) {
            const line = buffer.slice(0, newlineIdx).trim();
            buffer = buffer.slice(newlineIdx + 1);
            newlineIdx = buffer.indexOf('\n');
            if (!line) continue;
            try {
                const msg = JSON.parse(line);
                if (msg && msg.active) {
                    nativeStatus = 'connected';
                    nativeTrack = {
                        title: typeof msg.title === 'string' ? msg.title.trim() : '',
                        artist: typeof msg.artist === 'string' ? msg.artist.trim() : '',
                        album: typeof msg.album === 'string' ? msg.album.trim() : '',
                        coverUrl: typeof msg.coverUrl === 'string' && msg.coverUrl ? msg.coverUrl : null,
                        durationMs: Number(msg.durationMs) || 0,
                        progressMs: Number(msg.progressMs) || 0,
                        playing: Boolean(msg.playing),
                    };
                } else {
                    nativeStatus = 'waiting';
                    nativeTrack = { title: '', artist: '', album: '', coverUrl: null, durationMs: 0, progressMs: 0, playing: false };
                }
                publishTrackUpdate();
            } catch {
                // Ignore incomplete or non-JSON stdout lines.
            }
        }
    });

    windowsReaderProc.on('exit', () => {
        windowsReaderProc = null;
        if (!stopped) {
            setTimeout(startWindowsMediaReader, 3000);
        }
    });
}

function pollMacSpotify() {
    const script = [
        'if application "Spotify" is running then',
        '  tell application "Spotify"',
        '    set s to player state as string',
        '    if s is "stopped" then return "STOPPED"',
        '    return (name of current track) & "|||" & (artist of current track) & "|||" & (album of current track) & "|||" & (duration of current track as string) & "|||" & (player position as string) & "|||" & s & "|||" & (artwork url of current track)',
        '  end tell',
        'else',
        '  return "NOT_RUNNING"',
        'end if',
    ].join('\n');

    execFile('osascript', ['-e', script], { timeout: 1500 }, (err, stdout) => {
        if (err || !stdout) return;
        const out = stdout.trim();
        if (out === 'STOPPED' || out === 'NOT_RUNNING') {
            nativeStatus = 'waiting';
            nativeTrack = { title: '', artist: '', album: '', coverUrl: null, durationMs: 0, progressMs: 0, playing: false };
            publishTrackUpdate();
            return;
        }
        const parts = out.split('|||');
        if (parts.length < 6) return;
        const [title, artist, album, durRaw, posRaw, state, artUrl] = parts;
        const durationMs = normalizeDuration(Number(durRaw));
        const progressSec = Number(posRaw);
        const progressMs = Number.isFinite(progressSec) ? Math.max(0, Math.floor(progressSec * 1000)) : 0;
        nativeStatus = 'connected';
        nativeTrack = {
            title: (title || '').trim(),
            artist: (artist || '').trim(),
            album: (album || '').trim(),
            coverUrl: artUrl && artUrl.startsWith('http') ? artUrl.trim() : null,
            durationMs,
            progressMs,
            playing: state === 'playing',
        };
        publishTrackUpdate();
    });
}

function pollLinuxMpris() {
    execFile(
        'playerctl',
        ['--player=spotify,%any', 'metadata', '--format', '{{status}}|||{{xesam:title}}|||{{xesam:artist}}|||{{xesam:album}}|||{{mpris:length}}|||{{position}}|||{{mpris:artUrl}}'],
        { timeout: 1500 },
        (err, stdout) => {
            if (err || !stdout) {
                nativeStatus = 'waiting';
                nativeTrack = { title: '', artist: '', album: '', coverUrl: null, durationMs: 0, progressMs: 0, playing: false };
                publishTrackUpdate();
                return;
            }
            const parts = stdout.trim().split('|||');
            if (parts.length < 6) return;
            const [status, title, artist, album, lengthUs, posUs, artUrl] = parts;
            const durationMs = Math.max(0, Math.floor((Number(lengthUs) || 0) / 1000));
            const progressMs = Math.max(0, Math.floor((Number(posUs) || 0) / 1000));
            nativeStatus = 'connected';
            nativeTrack = {
                title: (title || '').trim(),
                artist: (artist || '').trim(),
                album: (album || '').trim(),
                coverUrl: artUrl && /^https?:\/\//i.test(artUrl) ? artUrl.trim() : null,
                durationMs,
                progressMs,
                playing: status === 'Playing',
            };
            publishTrackUpdate();
        }
    );
}

function startNativeMediaWatcher() {
    if (process.platform === 'win32') {
        startWindowsMediaReader();
        return;
    }
    if (process.platform === 'darwin') {
        pollMacSpotify();
        nativePollTimer = setInterval(pollMacSpotify, MAC_LINUX_POLL_MS);
        return;
    }
    if (process.platform === 'linux') {
        pollLinuxMpris();
        nativePollTimer = setInterval(pollLinuxMpris, MAC_LINUX_POLL_MS);
    }
}

function cleanTrackTitle(title) {
    return String(title || '')
        .replace(/\s*[-–—]\s*(?:remaster(?:ed)?|live|acoustic|radio edit|single version|album version|mono|stereo|deluxe|bonus track).*$/i, '')
        .replace(/\s*\((?:feat\.|ft\.|with|remaster(?:ed)?|live|acoustic|deluxe|explicit|clean|official)[^)]*\)/gi, '')
        .replace(/\s*\[(?:feat\.|ft\.|remaster(?:ed)?|live|explicit|deluxe)[^\]]*\]/gi, '')
        .trim();
}

function cleanArtistName(artist) {
    return String(artist || '').split(',')[0].split('&')[0].trim();
}

async function fetchJsonWithTimeout(url) {
    const response = await fetch(url, {
        headers: { 'User-Agent': getLyricsUserAgent(), Accept: 'application/json' },
        signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) return { ok: false, status: response.status, body: null };
    const body = await response.json();
    return { ok: true, status: response.status, body };
}

function pickBestSearchMatch(results, targetTitle, targetArtist, durationSec) {
    if (!Array.isArray(results) || results.length === 0) return null;
    const normTitle = cleanTrackTitle(targetTitle).toLowerCase();
    const normArtist = cleanArtistName(targetArtist).toLowerCase();

    let best = null;
    let bestScore = -Infinity;
    for (const item of results) {
        if (!item || (!item.syncedLyrics && !item.plainLyrics)) continue;
        let score = item.syncedLyrics ? 100 : 10;
        const itemTitle = cleanTrackTitle(item.trackName || '').toLowerCase();
        const itemArtist = cleanArtistName(item.artistName || '').toLowerCase();
        if (itemTitle === normTitle) score += 50;
        else if (itemTitle.includes(normTitle) || normTitle.includes(itemTitle)) score += 25;
        if (itemArtist === normArtist) score += 40;
        else if (itemArtist.includes(normArtist) || normArtist.includes(itemArtist)) score += 20;
        if (durationSec > 0 && Number(item.duration) > 0) {
            const diff = Math.abs(Number(item.duration) - durationSec);
            score -= Math.min(40, diff * 1.5);
        }
        if (score > bestScore) {
            bestScore = score;
            best = item;
        }
    }
    return best;
}

async function fetchLyrics(query) {
    const rawArtist = String((query && query.artist) || '').trim();
    const artist = /^unknown artist$/i.test(rawArtist) ? '' : rawArtist;
    const title = String((query && query.title) || '').trim();
    const album = String((query && query.album) || '').trim();
    const durationMs = Number((query && query.durationMs) || 0) || 0;
    const durationSec = durationMs > 0 ? Math.round(durationMs / 1000) : 0;

    if (!title) throw new Error('missing title');

    const key = trackKeyOf({ artist: rawArtist, title });
    if (wsLyrics && wsLyrics.key === key) {
        return wsLyrics;
    }

    if (artist) {
        // 1. Exact LRCLIB lookup with album and duration.
        const exactUrl = new URL('https://lrclib.net/api/get');
        exactUrl.searchParams.set('artist_name', artist);
        exactUrl.searchParams.set('track_name', title);
        if (album) exactUrl.searchParams.set('album_name', album);
        if (durationSec > 0) exactUrl.searchParams.set('duration', String(durationSec));
        const exact = await fetchJsonWithTimeout(exactUrl);
        if (exact.ok && exact.body && (exact.body.syncedLyrics || exact.body.plainLyrics)) {
            return {
                syncedLyrics: exact.body.syncedLyrics || '',
                plainLyrics: exact.body.plainLyrics || '',
                title: exact.body.trackName || title,
                artist: exact.body.artistName || artist,
                source: 'lrclib',
            };
        }

        // 2. Retry without album (Spotify edition names often differ from LRCLIB album tags).
        const cleanedTitle = cleanTrackTitle(title) || title;
        const primaryArtist = cleanArtistName(artist) || artist;
        const noAlbumUrl = new URL('https://lrclib.net/api/get');
        noAlbumUrl.searchParams.set('artist_name', primaryArtist);
        noAlbumUrl.searchParams.set('track_name', cleanedTitle);
        const noAlbum = await fetchJsonWithTimeout(noAlbumUrl);
        if (noAlbum.ok && noAlbum.body && (noAlbum.body.syncedLyrics || noAlbum.body.plainLyrics)) {
            return {
                syncedLyrics: noAlbum.body.syncedLyrics || '',
                plainLyrics: noAlbum.body.plainLyrics || '',
                title: noAlbum.body.trackName || title,
                artist: noAlbum.body.artistName || artist,
                source: 'lrclib',
            };
        }
    }

    // 3. Fuzzy LRCLIB search fallback.
    const cleanedTitle = cleanTrackTitle(title) || title;
    const primaryArtist = cleanArtistName(artist);
    const searchUrl = new URL('https://lrclib.net/api/search');
    searchUrl.searchParams.set('track_name', cleanedTitle);
    if (primaryArtist) searchUrl.searchParams.set('artist_name', primaryArtist);
    const search = await fetchJsonWithTimeout(searchUrl);
    const match = pickBestSearchMatch(search.body, title, artist, durationSec);
    if (match) {
        return {
            syncedLyrics: match.syncedLyrics || '',
            plainLyrics: match.plainLyrics || '',
            title: match.trackName || title,
            artist: match.artistName || artist,
            source: 'lrclib-search',
        };
    }

    return {
        syncedLyrics: '',
        plainLyrics: '',
        title,
        artist: rawArtist,
        source: 'none',
    };
}

async function fetchCover(query) {
    const rawArtist = String((query && query.artist) || '').trim();
    const artist = /^unknown artist$/i.test(rawArtist) ? '' : cleanArtistName(rawArtist);
    const title = cleanTrackTitle((query && query.title) || '');
    if (!title) return null;

    // 1. Deezer public search (high-res 1000px album cover).
    try {
        const deezerUrl = new URL('https://api.deezer.com/search');
        deezerUrl.searchParams.set('q', artist ? `artist:"${artist}" track:"${title}"` : title);
        deezerUrl.searchParams.set('limit', '1');
        const res = await fetch(deezerUrl, {
            headers: { Accept: 'application/json' },
            signal: AbortSignal.timeout(8000),
        });
        if (res.ok) {
            const body = await res.json();
            const cover = body?.data?.[0]?.album?.cover_xl || body?.data?.[0]?.album?.cover_big;
            if (typeof cover === 'string' && cover) return cover;
        }
    } catch {
        // Fall through to iTunes Search.
    }

    // 2. iTunes Search without custom bot User-Agent (custom UA causes empty results).
    try {
        const url = new URL('https://itunes.apple.com/search');
        url.searchParams.set('term', `${artist} ${title}`.trim());
        url.searchParams.set('entity', 'song');
        url.searchParams.set('limit', '1');
        const res = await fetch(url, {
            headers: { Accept: 'application/json' },
            signal: AbortSignal.timeout(8000),
        });
        if (res.ok) {
            const body = await res.json();
            const artwork = body?.results?.[0]?.artworkUrl100;
            if (typeof artwork === 'string' && artwork) {
                return artwork.replace('100x100bb', '600x600bb');
            }
        }
    } catch {
        // Cover lookup is optional.
    }
    return null;
}

function registerIpc() {
    ipcMain.handle('vis:get-track', (event) => {
        if (!isTrustedVisualizerSender(event)) return null;
        return getEffectiveState();
    });
    ipcMain.handle('vis:status', (event) => {
        if (!isTrustedVisualizerSender(event)) return null;
        return getEffectiveState().status;
    });
    ipcMain.handle('vis:fetch-lyrics', (event, query) => {
        if (!isTrustedVisualizerSender(event)) return null;
        return fetchLyrics(query);
    });
    ipcMain.handle('vis:fetch-cover', (event, query) => {
        if (!isTrustedVisualizerSender(event)) return null;
        return fetchCover(query);
    });
    ipcMain.handle('vis:set-always-on-top', (event, enabled) => {
        if (!isTrustedVisualizerSender(event)) return false;
        const next = Boolean(enabled);
        window.setAlwaysOnTop(next);
        refreshVisualizerTray();
        return window.isAlwaysOnTop();
    });
    ipcMain.handle('vis:toggle-fullscreen', (event) => {
        if (!isTrustedVisualizerSender(event)) return false;
        const next = !window.isFullScreen();
        window.setFullScreen(next);
        refreshVisualizerTray();
        return next;
    });
    ipcMain.handle('vis:get-window-state', (event) => {
        if (!isTrustedVisualizerSender(event)) return null;
        return {
            alwaysOnTop: window.isAlwaysOnTop(),
            fullScreen: window.isFullScreen(),
        };
    });
}

function resolveVisualizerAsset(...segments) {
    const candidates = [
        path.join(__dirname, '..', '..', ...segments),
        path.join(process.resourcesPath || '', ...segments),
    ];
    return candidates.find(candidate => candidate && fs.existsSync(candidate)) || null;
}

function focusVisualizerWindow() {
    if (!window || window.isDestroyed()) return;
    if (window.isMinimized()) window.restore();
    window.show();
    window.focus();
    refreshVisualizerTray();
}

function compareSemver(a, b) {
    const parse = (value) => String(value || '').replace(/^v/i, '').split('.').map(part => parseInt(part, 10) || 0);
    const pa = parse(a);
    const pb = parse(b);
    for (let i = 0; i < 3; i += 1) {
        const diff = (pa[i] || 0) - (pb[i] || 0);
        if (diff !== 0) return diff;
    }
    return 0;
}

async function checkVisualizerUpdates() {
    const current = app.getVersion();
    try {
        const response = await fetch(RELEASES_API_URL, {
            headers: { 'User-Agent': getLyricsUserAgent(), Accept: 'application/vnd.github+json' },
            signal: AbortSignal.timeout(10000),
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const release = await response.json();
        const latestTag = String(release?.tag_name || '').trim();
        if (latestTag && compareSemver(latestTag, current) > 0) {
            const { response: choice } = await dialog.showMessageBox(window || undefined, {
                type: 'info',
                title: 'LyricXY Visualizer Update',
                message: `Update available: ${latestTag}`,
                detail: `You are running v${current}. Open GitHub Releases to download ${latestTag}?`,
                buttons: ['Download Release', 'Later'],
                defaultId: 0,
                cancelId: 1,
            });
            if (choice === 0) {
                const candidateUrl = typeof release?.html_url === 'string' && /^https:\/\//i.test(release.html_url)
                    ? release.html_url
                    : RELEASES_PAGE_URL;
                await openExternalUrl(candidateUrl);
            }
            return;
        }
        await dialog.showMessageBox(window || undefined, {
            type: 'info',
            title: 'LyricXY Visualizer',
            message: `You are up to date (v${current}).`,
        });
    } catch (error) {
        log('Update check failed:', error?.message || error);
        await dialog.showMessageBox(window || undefined, {
            type: 'warning',
            title: 'Update Check Failed',
            message: 'Could not reach GitHub Releases right now.',
        });
    }
}

function refreshVisualizerTray() {
    if (!tray) return;
    const effective = getEffectiveState();
    const trackLabel = hasTrackInfo(effective)
        ? `${effective.title}${effective.artist ? ` — ${effective.artist}` : ''}`
        : 'Waiting for desktop playback…';
    const isVisible = Boolean(window && !window.isDestroyed() && window.isVisible());
    const alwaysOnTop = Boolean(window && !window.isDestroyed() && window.isAlwaysOnTop());
    const fullScreen = Boolean(window && !window.isDestroyed() && window.isFullScreen());
    const nextTraySignature = JSON.stringify([trackLabel, isVisible, alwaysOnTop, fullScreen]);
    if (nextTraySignature === lastTraySignature) return;
    lastTraySignature = nextTraySignature;

    tray.setToolTip(`LyricXY Visualizer · ${trackLabel}`);
    tray.setContextMenu(Menu.buildFromTemplate([
        { label: trackLabel.slice(0, 64), enabled: false },
        { type: 'separator' },
        {
            label: isVisible ? 'Hide Window' : 'Show Window',
            click: () => {
                if (!window || window.isDestroyed()) return;
                if (window.isVisible()) {
                    window.hide();
                } else {
                    focusVisualizerWindow();
                }
                refreshVisualizerTray();
            },
        },
        {
            label: 'Previous Style',
            click: () => send('vis:cycle-style', -1),
        },
        {
            label: 'Next Style',
            click: () => send('vis:cycle-style', 1),
        },
        { type: 'separator' },
        {
            label: 'Always on Top',
            type: 'checkbox',
            checked: alwaysOnTop,
            click: (menuItem) => {
                if (!window || window.isDestroyed()) return;
                window.setAlwaysOnTop(Boolean(menuItem.checked));
                sendWindowState();
                refreshVisualizerTray();
            },
        },
        {
            label: 'Fullscreen',
            type: 'checkbox',
            checked: fullScreen,
            click: () => {
                if (!window || window.isDestroyed()) return;
                window.setFullScreen(!window.isFullScreen());
                sendWindowState();
                refreshVisualizerTray();
            },
        },
        { type: 'separator' },
        {
            label: 'Check for Updates…',
            click: () => { void checkVisualizerUpdates(); },
        },
        {
            label: 'Quit',
            click: () => app.quit(),
        },
    ]));
}

function ensureVisualizerTray() {
    if (tray) {
        refreshVisualizerTray();
        return;
    }
    lastTraySignature = '';
    const iconFile = process.platform === 'darwin'
        ? resolveVisualizerAsset('build', 'trayTemplate.png')
        : (resolveVisualizerAsset('build', 'icon.png') || resolveVisualizerAsset('build', 'icon-color.png'));
    let image = iconFile ? nativeImage.createFromPath(iconFile) : nativeImage.createEmpty();
    if (!image.isEmpty() && process.platform !== 'darwin') {
        image = image.resize({ width: 18, height: 18 });
    }
    try {
        tray = new Tray(image);
    } catch (error) {
        log('Failed to create tray:', error?.message || error);
        return;
    }
    tray.on('click', focusVisualizerWindow);
    tray.on('double-click', focusVisualizerWindow);
    refreshVisualizerTray();
}

function isAllowedNavigation(targetUrl, devUrl) {
    try {
        const parsed = new URL(targetUrl);
        if (devUrl) {
            return parsed.origin === new URL(devUrl).origin;
        }
        return parsed.protocol === 'file:';
    } catch {
        return false;
    }
}

function createWindow() {
    const windowIcon = resolveVisualizerAsset('build', 'icon.png') || resolveVisualizerAsset('build', 'icon-color.png');
    window = new BrowserWindow({
        width: 1200,
        height: 820,
        minWidth: 480,
        minHeight: 540,
        backgroundColor: '#07060d',
        title: 'LyricXY Visualizer',
        ...(windowIcon ? { icon: windowIcon } : {}),
        webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            preload: path.join(__dirname, 'preload.cjs'),
        },
    });
    window.setMenuBarVisibility(false);
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

    const devUrl = process.env.LYRICX_VIS_DEV_URL;
    window.webContents.on('will-navigate', (event, targetUrl) => {
        if (!isAllowedNavigation(targetUrl, devUrl)) {
            event.preventDefault();
        }
    });
    if (devUrl) {
        void window.loadURL(devUrl);
    } else {
        const builtEntry = path.join(__dirname, '..', '..', 'dist-visualizer', 'visualizer-edition.html');
        if (fs.existsSync(builtEntry)) {
            void window.loadFile(builtEntry);
        } else {
            void window.loadFile(path.join(__dirname, '..', '..', 'visualizer', 'index.html'));
        }
    }

    window.on('show', refreshVisualizerTray);
    window.on('hide', refreshVisualizerTray);
    window.on('enter-full-screen', () => { sendWindowState(); refreshVisualizerTray(); });
    window.on('leave-full-screen', () => { sendWindowState(); refreshVisualizerTray(); });
    window.on('always-on-top-changed', () => { sendWindowState(); refreshVisualizerTray(); });
    window.on('closed', () => {
        window = null;
        refreshVisualizerTray();
    });
}

function cleanup() {
    stopped = true;
    lastTraySignature = '';
    if (tray) {
        tray.destroy();
        tray = null;
    }
    if (socket) {
        try { socket.close(); } catch { /* ignore */ }
        socket = null;
    }
    if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
    }
    if (nativePollTimer) {
        clearInterval(nativePollTimer);
        nativePollTimer = null;
    }
    if (windowsReaderProc) {
        try { windowsReaderProc.kill(); } catch { /* ignore */ }
        windowsReaderProc = null;
    }
}

app.whenReady().then(() => {
    if (process.platform === 'win32') {
        app.setAppUserModelId('top.izuna.lyricx.visualizer');
    }
    registerIpc();
    createWindow();
    ensureVisualizerTray();
    connectNowPlayingWs();
    startNativeMediaWatcher();
    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) {
            stopped = false;
            createWindow();
            ensureVisualizerTray();
            connectNowPlayingWs();
            startNativeMediaWatcher();
        }
    });
});

app.on('before-quit', cleanup);
app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        cleanup();
        app.quit();
    }
});
