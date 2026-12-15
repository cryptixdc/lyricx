import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMotionValue } from 'framer-motion';
import {
    buildStreamExternalUrl,
    findStreamFallback,
    mountStreamEmbedPlayer,
    searchStreamCatalog,
    type StreamCatalogTrack,
    type StreamEmbedHandle,
} from '../services/onlineMusic/mobileCatalog';
import { getStoredString, setStoredString } from '../stores/storagePrimitives';
import type { AudioBands, LyricData } from '../types';
import { findLatestActiveLineIndex } from '../utils/appPlaybackHelpers';
import { NO_LYRIC_LINES } from '../utils/lyrics/noLyricLines';
import { fetchMobileLyrics, parseMobileLrcContent } from './mobileLyrics';
import { OFFLINE_STUDIO_TRACKS, type OfflineStudioTrack } from './offlineStudioTracks';
import {
    addPluginListener,
    getCompanionPlugin,
    getMediaLibraryPlugin,
    hasNativeHttpBridge,
    mobileHttpRequest,
    openExternalUrl,
    type LocalMobileTrack,
    type PluginListenerHandle,
} from './nativeBridge';

// src/mobile/useMobileEngine.ts
// Unified mobile playback, queue, MediaStore library, companion sync, and MotionValue audio/time engine.

export type MobileSourceMode = 'stream' | 'local' | 'companion';

export interface MobileActiveTrack {
    id: string;
    source: MobileSourceMode;
    title: string;
    artist: string;
    album: string;
    durationSec: number;
    coverUrl: string | null;
    externalUrl?: string;
    uri?: string;
}

export type LyricStatus = 'idle' | 'loading' | 'ready' | 'missing';

const SOURCE_STORAGE_KEY = 'lyricx_mobile_source_mode_v1';
const SYNC_PACKAGES_STORAGE_KEY = 'lyricx_mobile_sync_packages_v1';
const EMPTY_SPECTRUM = new Uint8Array(new ArrayBuffer(64));

const loadInitialSource = (): MobileSourceMode => {
    const saved = getStoredString(SOURCE_STORAGE_KEY, 'stream');
    return saved === 'local' || saved === 'companion' ? saved : 'stream';
};

export const useMobileEngine = (langCode: string) => {
    const [sourceMode, setSourceModeState] = useState<MobileSourceMode>(loadInitialSource);
    const [syncFilter, setSyncFilterState] = useState<string>(() => getStoredString(SYNC_PACKAGES_STORAGE_KEY, 'all'));
    const [query, setQuery] = useState('english chartbusters');
    const [streamTracks, setStreamTracks] = useState<StreamCatalogTrack[]>([]);
    const [streamLoading, setStreamLoading] = useState(false);
    const [streamError, setStreamError] = useState<string | null>(null);
    const [localTracks, setLocalTracks] = useState<LocalMobileTrack[]>([]);
    const [activeTrack, setActiveTrack] = useState<MobileActiveTrack | null>(null);
    const [playing, setPlaying] = useState(false);
    const [lyrics, setLyrics] = useState<LyricData | null>(null);
    const [lyricStatus, setLyricStatus] = useState<LyricStatus>('idle');
    const [currentLineIndex, setCurrentLineIndex] = useState(-1);
    const [embedWarning, setEmbedWarning] = useState<string | null>(null);

    const currentTime = useMotionValue(0);
    const audioPower = useMotionValue(0);
    const bass = useMotionValue(0);
    const lowMid = useMotionValue(0);
    const mid = useMotionValue(0);
    const vocal = useMotionValue(0);
    const treble = useMotionValue(0);
    const spectrum = useMotionValue<Uint8Array<ArrayBuffer>>(EMPTY_SPECTRUM);
    const audioBands: AudioBands = useMemo(
        () => ({ bass, lowMid, mid, vocal, treble, spectrum }),
        [bass, lowMid, mid, spectrum, treble, vocal],
    );

    const activeTrackRef = useRef<MobileActiveTrack | null>(null);
    const playingRef = useRef(false);
    const lyricsRef = useRef<LyricData | null>(null);
    const lineIndexRef = useRef(-1);
    const streamPlayerRef = useRef<StreamEmbedHandle | null>(null);
    const activeStreamVideoIdRef = useRef<string | null>(null);
    const failedStreamIdsRef = useRef<Set<string>>(new Set());
    const fallbackHopsRef = useRef(0);
    const searchSeqRef = useRef(0);
    const objectUrlsRef = useRef<string[]>([]);
    const webAudioElRef = useRef<HTMLAudioElement | null>(null);
    const audioCtxRef = useRef<AudioContext | null>(null);
    const analyserRef = useRef<AnalyserNode | null>(null);
    const analyserSourceConnectedRef = useRef(false);
    const lastHardwareSpectrumAtRef = useRef(0);
    const hardwareSpectrumBufRef = useRef<Uint8Array<ArrayBuffer>>(new Uint8Array(new ArrayBuffer(64)));
    const nativeClockRef = useRef({ baseSec: 0, anchoredAtMs: 0 });
    const companionClockRef = useRef({ baseSec: 0, anchoredAtMs: Date.now(), playing: false });

    activeTrackRef.current = activeTrack;
    playingRef.current = playing;
    lyricsRef.current = lyrics;

    const setSourceMode = useCallback((mode: MobileSourceMode) => {
        setSourceModeState(mode);
        setStoredString(SOURCE_STORAGE_KEY, mode);
    }, []);

    const setSyncFilter = useCallback((filter: string) => {
        setSyncFilterState(filter);
        setStoredString(SYNC_PACKAGES_STORAGE_KEY, filter);
        void getCompanionPlugin()?.setAllowedPackages?.({ packagesCsv: filter });
    }, []);

    const loadLyricsForTrack = useCallback(async (track: MobileActiveTrack) => {
        setLyricStatus('loading');
        setLyrics(null);
        setCurrentLineIndex(-1);
        lineIndexRef.current = -1;
        const result = await fetchMobileLyrics({
            title: track.title,
            artist: track.artist,
            album: track.album,
            durationSec: track.durationSec,
        });
        if (activeTrackRef.current?.id !== track.id) return;
        if (result?.lines?.length) {
            setLyrics(result);
            setLyricStatus('ready');
        } else {
            setLyrics(null);
            setLyricStatus('missing');
        }
    }, []);

    const applyLocalLrcFile = useCallback(async (file: File) => {
        const text = await file.text();
        const dur = activeTrackRef.current?.durationSec || 0;
        const parsed = await parseMobileLrcContent(text, text, dur);
        if (parsed?.lines?.length) {
            setLyrics(parsed);
            setLyricStatus('ready');
        }
    }, []);

    const searchCatalog = useCallback(async (searchText: string) => {
        const trimmed = searchText.trim();
        if (!trimmed) return;
        const seq = ++searchSeqRef.current;
        setQuery(trimmed);
        setStreamLoading(true);
        setStreamError(null);
        try {
            const results = await searchStreamCatalog(
                trimmed,
                langCode,
                (url, body) => mobileHttpRequest('POST', url, body),
            );
            if (searchSeqRef.current !== seq) return;
            setStreamTracks(results);
        } catch (err) {
            if (searchSeqRef.current !== seq) return;
            setStreamError(err instanceof Error ? err.message : 'Search failed');
        } finally {
            if (searchSeqRef.current === seq) {
                setStreamLoading(false);
            }
        }
    }, [langCode]);

    const refreshLocalLibrary = useCallback(async (promptPermission = true) => {
        const media = getMediaLibraryPlugin();
        if (!media?.getLocalTracks) return;
        try {
            const perm = await media.hasAudioPermission?.();
            if (perm && !perm.granted) {
                if (!promptPermission) return;
                const req = await media.requestAudioPermission?.();
                if (!req?.granted) return;
            }
            const res = await media.getLocalTracks();
            if (Array.isArray(res?.tracks)) {
                setLocalTracks(res.tracks);
            }
        } catch {
            // Permission denied or unavailable.
        }
    }, []);

    const addBrowserAudioFiles = useCallback((files: FileList | null) => {
        if (!files || !files.length) return;
        const added: LocalMobileTrack[] = [];
        Array.from(files).forEach((file, idx) => {
            const objectUrl = URL.createObjectURL(file);
            objectUrlsRef.current.push(objectUrl);
            added.push({
                id: `web-file-${Date.now()}-${idx}`,
                title: file.name.replace(/\.[^.]+$/, ''),
                artist: 'Local File',
                album: 'Device Storage',
                durationSec: 0,
                uri: objectUrl,
            });
        });
        setLocalTracks(prev => [...added, ...prev]);
    }, []);

    const stopOtherTransports = useCallback((keepSource: MobileSourceMode) => {
        if (keepSource !== 'stream' && streamPlayerRef.current) {
            try { streamPlayerRef.current.stopVideo(); } catch { /* ignore */ }
        }
        if (keepSource !== 'local') {
            const media = getMediaLibraryPlugin();
            if (keepSource === 'companion') {
                void Promise.resolve(media?.stopTrack?.()).catch(() => {});
            } else {
                void Promise.resolve(media?.pauseTrack?.()).catch(() => {});
            }
            if (webAudioElRef.current && !webAudioElRef.current.paused) {
                webAudioElRef.current.pause();
            }
        }
    }, []);

    const stepQueueRef = useRef<(delta: number) => void>(() => {});

    const syncMediaSession = useCallback((track: MobileActiveTrack) => {
        if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || !window.MediaMetadata) return;
        try {
            navigator.mediaSession.metadata = new window.MediaMetadata({
                title: track.title,
                artist: track.artist || 'LYRICX',
                album: track.album || 'LYRICX Mobile',
                artwork: track.coverUrl ? [{ src: track.coverUrl, sizes: '512x512', type: 'image/jpeg' }] : [],
            });
            navigator.mediaSession.setActionHandler('previoustrack', () => stepQueueRef.current(-1));
            navigator.mediaSession.setActionHandler('nexttrack', () => stepQueueRef.current(1));
        } catch {
            // Unsupported action handlers ignored.
        }
    }, []);

    const handleStreamEmbedError = useCallback(async () => {
        const current = activeTrackRef.current;
        if (!current || current.source !== 'stream') return;
        const failingId = activeStreamVideoIdRef.current || current.id;
        failedStreamIdsRef.current.add(failingId);
        if (fallbackHopsRef.current >= 2) {
            setEmbedWarning('Playback restricted in inline view — tap Open External below.');
            return;
        }
        fallbackHopsRef.current += 1;
        setEmbedWarning('Switching to alternate audio stream…');
        try {
            const alt = await findStreamFallback(
                current.title,
                current.artist,
                failedStreamIdsRef.current,
                langCode,
                (url, body) => mobileHttpRequest('POST', url, body),
            );
            if (activeTrackRef.current?.id !== current.id) return;
            if (alt) {
                activeStreamVideoIdRef.current = alt.id;
                if (streamPlayerRef.current) streamPlayerRef.current.loadVideoById(alt.id);
                setActiveTrack(prev => (prev && prev.id === current.id
                    ? { ...prev, externalUrl: buildStreamExternalUrl(alt.id) }
                    : prev));
                return;
            }
        } catch {
            // Fall through to blocked warning.
        }
        if (activeTrackRef.current?.id === current.id) {
            setEmbedWarning('Stream restricted inline — tap Open External below.');
        }
    }, [langCode]);

    const ensureStreamEmbedMounted = useCallback((videoId: string) => {
        if (streamPlayerRef.current) {
            streamPlayerRef.current.loadVideoById(videoId);
            return;
        }
        mountStreamEmbedPlayer('mobileStreamMount', 'mobileStreamIframeScript', videoId, {
            onPlaying: () => {
                setPlaying(true);
                setEmbedWarning(null);
            },
            onPaused: () => setPlaying(false),
            onEnded: () => stepQueueRef.current(1),
            onError: () => { void handleStreamEmbedError(); },
            onPlayerCreated: (player) => { streamPlayerRef.current = player; },
            shouldAutoMountOnReady: () => activeTrackRef.current?.source === 'stream',
        });
    }, [handleStreamEmbedError]);

    const playStreamTrack = useCallback((track: StreamCatalogTrack) => {
        stopOtherTransports('stream');
        fallbackHopsRef.current = 0;
        activeStreamVideoIdRef.current = track.id;
        setEmbedWarning(null);
        const next: MobileActiveTrack = {
            id: track.id,
            source: 'stream',
            title: track.title,
            artist: track.artist,
            album: track.subtitle || 'Streaming',
            durationSec: track.durationSec,
            coverUrl: track.thumbUrl || null,
            externalUrl: buildStreamExternalUrl(track.id),
        };
        setSourceMode('stream');
        setActiveTrack(next);
        setPlaying(true);
        currentTime.set(0);
        syncMediaSession(next);
        ensureStreamEmbedMounted(track.id);
        void loadLyricsForTrack(next);
    }, [currentTime, ensureStreamEmbedMounted, loadLyricsForTrack, setSourceMode, stopOtherTransports, syncMediaSession]);

    const playLocalTrack = useCallback(async (track: LocalMobileTrack | OfflineStudioTrack) => {
        stopOtherTransports('local');
        setEmbedWarning(null);
        const bundledLrc = 'lrcText' in track ? track.lrcText : undefined;
        const next: MobileActiveTrack = {
            id: track.id,
            source: 'local',
            title: track.title,
            artist: track.artist || 'Local Artist',
            album: track.album || 'Device Library',
            durationSec: track.durationSec,
            coverUrl: track.artworkDataUrl || null,
            uri: track.uri,
        };
        activeTrackRef.current = next;
        nativeClockRef.current = { baseSec: 0, anchoredAtMs: performance.now() };
        setSourceMode('local');
        setActiveTrack(next);
        setPlaying(true);
        currentTime.set(0);
        syncMediaSession(next);
        if (bundledLrc) {
            setLyricStatus('loading');
            setLyrics(null);
            setCurrentLineIndex(-1);
            lineIndexRef.current = -1;
            void parseMobileLrcContent(bundledLrc, bundledLrc, track.durationSec).then(parsed => {
                if (activeTrackRef.current?.id !== next.id) return;
                if (parsed?.lines?.length) {
                    setLyrics(parsed);
                    setLyricStatus('ready');
                } else {
                    void loadLyricsForTrack(next);
                }
            }).catch(() => {
                if (activeTrackRef.current?.id === next.id) {
                    void loadLyricsForTrack(next);
                }
            });
        } else {
            void loadLyricsForTrack(next);
        }

        const media = getMediaLibraryPlugin();
        const isBlobUri = track.uri.startsWith('blob:');
        if (media?.playTrack && !isBlobUri) {
            await media.playTrack({
                uri: track.uri,
                title: next.title,
                artist: next.artist,
                album: next.album,
                artwork: next.coverUrl ?? undefined,
            });
            return;
        }

        // Browser <audio> + real WebAudio AnalyserNode path (desktop web, browser test, or Android blob: picks)
        if (!webAudioElRef.current) {
            webAudioElRef.current = new Audio();
            webAudioElRef.current.addEventListener('ended', () => stepQueueRef.current(1));
        }
        const audio = webAudioElRef.current;
        audio.src = track.uri;
        if (!audioCtxRef.current) {
            const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
            if (Ctx) {
                audioCtxRef.current = new Ctx();
                analyserRef.current = audioCtxRef.current.createAnalyser();
                analyserRef.current.fftSize = 128;
                analyserRef.current.connect(audioCtxRef.current.destination);
            }
        }
        if (audioCtxRef.current?.state === 'suspended') {
            void audioCtxRef.current.resume();
        }
        if (audioCtxRef.current && analyserRef.current && !analyserSourceConnectedRef.current) {
            const srcNode = audioCtxRef.current.createMediaElementSource(audio);
            srcNode.connect(analyserRef.current);
            analyserSourceConnectedRef.current = true;
        }
        await audio.play().catch(() => {});
        if (activeTrackRef.current?.id === next.id && media?.syncSessionMetadata) {
            void Promise.resolve(media.syncSessionMetadata({
                title: next.title,
                artist: next.artist,
                album: next.album,
                durationSec: next.durationSec,
                positionSec: 0,
                playing: true,
            })).catch(() => {});
        }
    }, [currentTime, loadLyricsForTrack, setSourceMode, stopOtherTransports, syncMediaSession]);

    const stepQueue = useCallback((delta: number) => {
        if (sourceMode === 'companion') return;
        const current = activeTrackRef.current;
        const localPool = localTracks.length > 0 ? localTracks : OFFLINE_STUDIO_TRACKS;
        if (sourceMode === 'local' && localPool.length > 0) {
            const idx = current ? localPool.findIndex(t => t.id === current.id) : -1;
            const targetIdx = idx < 0 ? 0 : (idx + delta + localPool.length) % localPool.length;
            void playLocalTrack(localPool[targetIdx]);
            return;
        }
        if (streamTracks.length > 0) {
            const idx = current ? streamTracks.findIndex(t => t.id === current.id) : -1;
            const targetIdx = idx < 0 ? 0 : (idx + delta + streamTracks.length) % streamTracks.length;
            playStreamTrack(streamTracks[targetIdx]);
        }
    }, [localTracks, playLocalTrack, playStreamTrack, sourceMode, streamTracks]);

    stepQueueRef.current = stepQueue;

    const togglePlayPause = useCallback(() => {
        const current = activeTrackRef.current;
        if (!current || current.source === 'companion') return;
        const nextPlaying = !playingRef.current;
        if (current.source === 'local') {
            const media = getMediaLibraryPlugin();
            const isNative = Boolean(media?.playTrack && !current.uri?.startsWith('blob:'));
            if (isNative && media) {
                if (nextPlaying) {
                    nativeClockRef.current.anchoredAtMs = performance.now();
                    void media.resumeTrack?.();
                } else {
                    nativeClockRef.current.baseSec = currentTime.get();
                    void media.pauseTrack?.();
                }
            } else if (webAudioElRef.current) {
                if (nextPlaying) void webAudioElRef.current.play().catch(() => {});
                else webAudioElRef.current.pause();
            }
        } else if (streamPlayerRef.current) {
            if (nextPlaying) streamPlayerRef.current.playVideo();
            else streamPlayerRef.current.pauseVideo();
        }
        setPlaying(nextPlaying);
    }, [currentTime]);

    const seekTo = useCallback((sec: number) => {
        const clamped = Math.max(0, sec);
        const current = activeTrackRef.current;
        currentTime.set(clamped);
        nativeClockRef.current = { baseSec: clamped, anchoredAtMs: performance.now() };
        if (current?.source === 'local') {
            const media = getMediaLibraryPlugin();
            const isNative = Boolean(media?.seekTo && !current.uri?.startsWith('blob:'));
            if (isNative && media?.seekTo) void media.seekTo({ positionMs: Math.round(clamped * 1000) });
            else if (webAudioElRef.current) webAudioElRef.current.currentTime = clamped;
        } else if (current?.source === 'stream' && streamPlayerRef.current) {
            streamPlayerRef.current.seekTo(clamped, true);
        }
    }, [currentTime]);

    // Subscribe to native companion NotificationListener updates when in companion mode or incoming events
    useEffect(() => {
        const companion = getCompanionPlugin();
        if (!companion) return;
        let disposed = false;
        let handle: PluginListenerHandle | null = null;

        const applyCompanionPayload = (payload: {
            title?: string;
            artist?: string;
            album?: string;
            durationMs?: number;
            progressMs?: number;
            playing?: boolean;
        } | null | undefined) => {
            if (disposed || sourceMode !== 'companion' || !payload) return;
            const title = (payload.title || '').trim();
            const artist = (payload.artist || '').trim();
            if (!title) return;
            const trackId = `comp-${artist}-${title}`.toLowerCase().replace(/\s+/g, '-');
            companionClockRef.current = {
                baseSec: (payload.progressMs || 0) / 1000,
                anchoredAtMs: Date.now(),
                playing: Boolean(payload.playing),
            };
            setPlaying(Boolean(payload.playing));
            if (activeTrackRef.current?.id !== trackId) {
                const track: MobileActiveTrack = {
                    id: trackId,
                    source: 'companion',
                    title,
                    artist: artist || 'External App',
                    album: payload.album || 'Companion Sync',
                    durationSec: (payload.durationMs || 0) / 1000,
                    coverUrl: null,
                };
                setActiveTrack(track);
                void loadLyricsForTrack(track);
            }
        };

        if (sourceMode === 'companion') {
            try {
                void Promise.resolve(companion.setAllowedPackages?.({ packagesCsv: syncFilter })).catch(() => {});
                void Promise.resolve(companion.getNowPlaying?.()).then(applyCompanionPayload).catch(() => {});
            } catch { /* ignore */ }
        }

        addPluginListener(
            companion,
            'nowPlaying',
            (payload) => applyCompanionPayload(payload as Parameters<typeof applyCompanionPayload>[0]),
            (h) => { handle = h; },
            () => disposed,
        );

        return () => {
            disposed = true;
            if (handle) {
                try { void handle.remove(); } catch { /* ignore */ }
            }
        };
    }, [loadLyricsForTrack, sourceMode, syncFilter]);

    // Native MediaLibrary playback events + spectrum FFT listener
    useEffect(() => {
        const media = getMediaLibraryPlugin();
        if (!media?.addListener) return;
        let disposed = false;
        const handles: PluginListenerHandle[] = [];
        const pushHandle = (h: PluginListenerHandle) => { handles.push(h); };
        const isDisposed = () => disposed;

        addPluginListener(media, 'trackEnded', () => {
            if (!disposed) stepQueueRef.current(1);
        }, pushHandle, isDisposed);
        addPluginListener(media, 'playbackState', (payload) => {
            if (disposed || !payload || typeof payload !== 'object') return;
            const nextPlaying = (payload as { playing?: boolean }).playing;
            if (typeof nextPlaying !== 'boolean') return;
            const src = activeTrackRef.current?.source;
            if (src === 'local') {
                setPlaying(nextPlaying);
                if (!webAudioElRef.current?.src) return;
                if (nextPlaying) void webAudioElRef.current.play().catch(() => {});
                else webAudioElRef.current.pause();
            } else if (src === 'stream' && streamPlayerRef.current) {
                if (nextPlaying) streamPlayerRef.current.playVideo();
                else streamPlayerRef.current.pauseVideo();
                setPlaying(nextPlaying);
            }
        }, pushHandle, isDisposed);
        addPluginListener(media, 'skipNext', () => {
            if (!disposed) stepQueueRef.current(1);
        }, pushHandle, isDisposed);
        addPluginListener(media, 'skipPrev', () => {
            if (!disposed) stepQueueRef.current(-1);
        }, pushHandle, isDisposed);
        addPluginListener(media, 'seekRequested', (payload) => {
            if (disposed || !payload || typeof payload !== 'object') return;
            const posMs = (payload as { positionMs?: number }).positionMs;
            if (typeof posMs !== 'number') return;
            const clamped = Math.max(0, posMs / 1000);
            currentTime.set(clamped);
            nativeClockRef.current = { baseSec: clamped, anchoredAtMs: performance.now() };
            if (activeTrackRef.current?.source === 'stream' && streamPlayerRef.current) {
                streamPlayerRef.current.seekTo(clamped, true);
            }
        }, pushHandle, isDisposed);
        addPluginListener(media, 'spectrum', (payload) => {
            if (disposed || !payload || typeof payload !== 'object') return;
            const p = payload as { power?: number; bass?: number; mid?: number; treble?: number; bins?: number[] };
            lastHardwareSpectrumAtRef.current = performance.now();
            if (typeof p.power === 'number') audioPower.set(p.power);
            if (typeof p.bass === 'number') bass.set(p.bass);
            if (typeof p.mid === 'number') { lowMid.set(p.mid); mid.set(p.mid); vocal.set(p.mid); }
            if (typeof p.treble === 'number') treble.set(p.treble);
            if (Array.isArray(p.bins) && p.bins.length > 0) {
                const buf = hardwareSpectrumBufRef.current;
                const binLen = p.bins.length;
                for (let i = 0; i < 64; i += 1) {
                    const srcIdx = Math.min(binLen - 1, Math.floor((i / 64) * binLen));
                    buf[i] = Math.max(0, Math.min(255, Math.round(p.bins[srcIdx] * 255)));
                }
                spectrum.set(buf);
            }
        }, pushHandle, isDisposed);
        return () => {
            disposed = true;
            handles.forEach(h => {
                try { void h.remove(); } catch { /* ignore */ }
            });
        };
    }, [audioPower, bass, currentTime, lowMid, mid, spectrum, treble, vocal]);

    // Animation clock driving currentTime, lyric line index, and WebAudio FFT / envelope only while active & playing
    useEffect(() => {
        if (!playing || !activeTrack) return;
        let rafId = 0;
        const binBuffer = new Uint8Array(new ArrayBuffer(64));

        const tick = (nowMs: number) => {
            const current = activeTrackRef.current;
            let timeSec = currentTime.get();

            if (current?.source === 'local') {
                if (webAudioElRef.current && !webAudioElRef.current.paused) {
                    timeSec = webAudioElRef.current.currentTime;
                } else if (playingRef.current) {
                    const snap = nativeClockRef.current;
                    const interpolated = snap.baseSec + Math.max(0, (nowMs - snap.anchoredAtMs) * 0.001);
                    timeSec = current.durationSec > 0 ? Math.min(current.durationSec, interpolated) : interpolated;
                }
            } else if (current?.source === 'stream' && streamPlayerRef.current && playingRef.current) {
                try { timeSec = streamPlayerRef.current.getCurrentTime() || timeSec; } catch { /* ignore */ }
            } else if (current?.source === 'companion') {
                const snap = companionClockRef.current;
                timeSec = snap.playing ? snap.baseSec + (Date.now() - snap.anchoredAtMs) / 1000 : snap.baseSec;
            }
            currentTime.set(timeSec);

            const activeLines = lyricsRef.current?.lines ?? NO_LYRIC_LINES;
            const nextLineIdx = findLatestActiveLineIndex(activeLines, timeSec + 0.15);
            if (nextLineIdx !== lineIndexRef.current) {
                lineIndexRef.current = nextLineIdx;
                setCurrentLineIndex(nextLineIdx);
            }

            if (analyserRef.current && playingRef.current) {
                analyserRef.current.getByteFrequencyData(binBuffer);
                let sum = 0;
                let bSum = 0;
                let mSum = 0;
                let tSum = 0;
                for (let i = 0; i < 64; i += 1) {
                    const val = binBuffer[i] / 255;
                    sum += val;
                    if (i < 8) bSum += val;
                    else if (i < 28) mSum += val;
                    else tSum += val;
                }
                audioPower.set(sum / 64);
                bass.set(bSum / 8);
                lowMid.set((bSum / 8 + mSum / 20) * 0.5);
                mid.set(mSum / 20);
                vocal.set(mSum / 20);
                treble.set(tSum / 36);
                spectrum.set(binBuffer);
            } else if (playingRef.current && nowMs - lastHardwareSpectrumAtRef.current > 220) {
                const t = nowMs * 0.001;
                const b = 0.36 + 0.28 * Math.sin(t * 2.7);
                const m = 0.28 + 0.22 * Math.sin(t * 4.3 + 0.9);
                const tr = 0.22 + 0.18 * Math.cos(t * 5.9);
                bass.set(b);
                lowMid.set((b + m) * 0.5);
                mid.set(m);
                vocal.set(m);
                treble.set(tr);
                audioPower.set((b + m + tr) / 3);
                for (let i = 0; i < 64; i += 1) {
                    const weight = i < 12 ? b : i < 36 ? m : tr;
                    const wave = 0.5 + 0.5 * Math.sin(t * 4.4 + i * 0.38);
                    binBuffer[i] = Math.round(Math.max(0, Math.min(1, weight * (0.65 + 0.35 * wave))) * 255);
                }
                spectrum.set(binBuffer);
            }

            rafId = requestAnimationFrame(tick);
        };

        rafId = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(rafId);
    }, [activeTrack, audioPower, bass, currentTime, lowMid, mid, playing, spectrum, treble, vocal]);

    // Release created blob ObjectURLs & WebAudio context on unmount
    useEffect(() => {
        return () => {
            objectUrlsRef.current.forEach(url => URL.revokeObjectURL(url));
            objectUrlsRef.current = [];
            if (webAudioElRef.current) {
                webAudioElRef.current.pause();
                webAudioElRef.current.src = '';
            }
            if (audioCtxRef.current) {
                void audioCtxRef.current.close().catch(() => {});
                audioCtxRef.current = null;
            }
        };
    }, []);

    // Mirror active non-MediaStore tracks (Stream) onto native Android Lockscreen MediaSession
    useEffect(() => {
        if (!activeTrack || activeTrack.source !== 'stream') return;
        const media = getMediaLibraryPlugin();
        if (!media?.syncSessionMetadata) return;
        void Promise.resolve(media.syncSessionMetadata({
            title: activeTrack.title,
            artist: activeTrack.artist,
            album: activeTrack.album,
            durationSec: activeTrack.durationSec,
            positionSec: currentTime.get(),
            playing,
        })).catch(() => {});
    }, [activeTrack, currentTime, playing]);

    // Periodic sync for native Android MediaLibrary position (60fps clock interpolates between polls)
    useEffect(() => {
        if (!playing || activeTrack?.source !== 'local' || activeTrack.uri?.startsWith('blob:')) return;
        const media = getMediaLibraryPlugin();
        if (!media?.getPosition) return;
        const timer = window.setInterval(() => {
            try {
                void Promise.resolve(media.getPosition?.()).then(pos => {
                    if (typeof pos?.positionMs === 'number') {
                        const sec = pos.positionMs / 1000;
                        const predicted = nativeClockRef.current.baseSec + (performance.now() - nativeClockRef.current.anchoredAtMs) * 0.001;
                        if (Math.abs(sec - predicted) > 0.08 || !playingRef.current) {
                            nativeClockRef.current = { baseSec: sec, anchoredAtMs: performance.now() };
                        }
                    }
                }).catch(() => {});
            } catch { /* ignore */ }
        }, 250);
        return () => window.clearInterval(timer);
    }, [activeTrack?.source, activeTrack?.uri, playing]);

    useEffect(() => {
        if (hasNativeHttpBridge()) {
            void searchCatalog('english chartbusters');
        }
        // Silently scan local MediaStore only if permission was already granted; avoid eager prompt on boot.
        void refreshLocalLibrary(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- trigger initial catalog search and MediaStore scan once on mount
    }, []);

    return {
        sourceMode,
        setSourceMode,
        syncFilter,
        setSyncFilter,
        query,
        setQuery,
        streamTracks,
        streamLoading,
        streamError,
        localTracks,
        activeTrack,
        playing,
        lyrics,
        lyricStatus,
        currentLineIndex,
        embedWarning,
        currentTime,
        audioPower,
        audioBands,
        searchCatalog,
        refreshLocalLibrary,
        addBrowserAudioFiles,
        applyLocalLrcFile,
        playStreamTrack,
        playLocalTrack,
        stepQueue,
        togglePlayPause,
        seekTo,
        openActiveExternal: () => {
            if (activeTrack?.externalUrl) void openExternalUrl(activeTrack.externalUrl);
        },
    };
};
