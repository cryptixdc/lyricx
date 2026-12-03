import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMotionValue } from 'framer-motion';
import type { AudioBands, Line, LyricData } from '../types';
import { NowPlayingProvider } from '../services/nowPlayingProvider';
import { LyricParserFactory } from '../utils/lyrics/LyricParserFactory';
import { buildNowPlayingLyricSource } from '../utils/lyrics/nowPlayingSource';
import { detectNonTtmlTimedLyricFormat } from '../utils/lyrics/formatDetection';
import { NO_LYRIC_LINES } from '../utils/lyrics/noLyricLines';
import { findLatestActiveLineIndex } from '../utils/appPlaybackHelpers';
import {
    getVisualizerBridge,
    type VisualizerBridgeLyricsResult,
    type VisualizerBridgeStatus,
    type VisualizerBridgeTrack,
} from './visualizerBridge';

// src/visualizerEdition/useSpotifyVisualizerFeed.ts
// Bridges background Spotify/system-media playback, automatic LRCLIB lyrics lookup, cover lookup,
// and loopback/synthetic audio bands into MotionValues for VisualizerRenderer.

const EMPTY_SPECTRUM = new Uint8Array(new ArrayBuffer(64));
const LOOPBACK_DEVICE_PATTERN = /loopback|stereo mix|monitor|blackhole|vb-cable|cable output/i;
const TRACK_POLL_INTERVAL_MS = 900;

export type SpotifyFeedTrack = {
    key: string;
    title: string;
    artist: string;
    album: string;
    coverUrl: string | null;
    durationSec: number;
    playing: boolean;
    source: 'now-playing' | 'system-media' | 'none';
};

export type LyricLookupState = 'idle' | 'loading' | 'found' | 'not-found' | 'error';

const makeTrackKey = (artist: string, title: string): string => (
    `${artist}|${title}`.toLowerCase().replace(/\s+/g, ' ').trim()
);

const normalizeTrack = (raw: VisualizerBridgeTrack | null | undefined): SpotifyFeedTrack | null => {
    if (!raw) return null;
    const title = String(raw.title || '').trim();
    const artist = String(raw.artist || '').trim();
    if (!title && !artist) return null;
    const resolvedTitle = title || 'Now Playing';
    const resolvedArtist = artist || 'Unknown Artist';
    return {
        key: makeTrackKey(resolvedArtist, resolvedTitle),
        title: resolvedTitle,
        artist: resolvedArtist,
        album: String(raw.album || '').trim(),
        coverUrl: raw.coverUrl || null,
        durationSec: raw.durationMs > 0 ? raw.durationMs / 1000 : 0,
        playing: Boolean(raw.playing),
        source: raw.source ?? 'system-media',
    };
};

const parsePlainTextLyrics = (plainLyrics: string, durationSec: number): LyricData | null => {
    const rawLines = plainLyrics
        .split(/\r?\n/)
        .map(line => line.trim())
        .filter(Boolean);
    if (rawLines.length === 0) return null;

    const totalSec = durationSec > 10 ? durationSec : Math.max(60, rawLines.length * 4);
    const stepSec = totalSec / rawLines.length;
    const lines: Line[] = rawLines.map((text, index) => {
        const startTime = index * stepSec;
        const endTime = (index + 1) * stepSec;
        return {
            startTime,
            endTime,
            fullText: text,
            words: [{ text, startTime, endTime }],
        };
    });
    return { lines, title: '', artist: '' };
};

const parseLyricsPayload = async (
    result: VisualizerBridgeLyricsResult | null,
    durationSec: number,
): Promise<LyricData | null> => {
    if (!result) return null;

    if (result.karaokeLyric && result.karaokeLyric.trim()) {
        const wsMapped = buildNowPlayingLyricSource({
            source: result.source ?? null,
            title: result.title ?? '',
            artist: result.artist ?? '',
            durationMs: durationSec > 0 ? durationSec * 1000 : null,
            hasLyric: Boolean(result.syncedLyrics?.trim()),
            hasTranslatedLyric: Boolean(result.translatedLyric?.trim()),
            hasKaraokeLyric: true,
            lrc: result.syncedLyrics ?? null,
            translatedLyric: result.translatedLyric ?? null,
            karaokeLyric: result.karaokeLyric,
        });
        if (wsMapped) {
            const parsed = await LyricParserFactory.parse(wsMapped as never);
            if (parsed?.lines?.length) return parsed;
        }
    }

    const synced = result.syncedLyrics?.trim() || '';
    if (synced) {
        const parsed = await LyricParserFactory.parse({
            type: 'local',
            lrcContent: synced,
            ...(result.translatedLyric?.trim() ? { tLrcContent: result.translatedLyric.trim() } : {}),
            formatHint: detectNonTtmlTimedLyricFormat(synced),
        });
        if (parsed?.lines?.length) return parsed;
    }

    if (result.plainLyrics?.trim()) {
        return parsePlainTextLyrics(result.plainLyrics, durationSec);
    }

    return null;
};

const fetchLyricsDirectInBrowser = async (query: {
    artist: string;
    title: string;
    album?: string;
    durationMs?: number;
}): Promise<VisualizerBridgeLyricsResult | null> => {
    const url = new URL('https://lrclib.net/api/get');
    url.searchParams.set('artist_name', query.artist);
    url.searchParams.set('track_name', query.title);
    if (query.album) url.searchParams.set('album_name', query.album);
    if (query.durationMs && query.durationMs > 0) {
        url.searchParams.set('duration', String(Math.round(query.durationMs / 1000)));
    }
    const response = await fetch(url.toString(), { headers: { Accept: 'application/json' } });
    if (!response.ok) return null;
    const body = await response.json() as {
        syncedLyrics?: string;
        plainLyrics?: string;
        trackName?: string;
        artistName?: string;
    };
    return {
        syncedLyrics: body.syncedLyrics || '',
        plainLyrics: body.plainLyrics || '',
        title: body.trackName || query.title,
        artist: body.artistName || query.artist,
        source: 'lrclib',
    };
};

const averageBand = (bins: Uint8Array, startFrac: number, endFrac: number): number => {
    const len = bins.length;
    if (len === 0) return 0;
    const start = Math.max(0, Math.floor(startFrac * len));
    const end = Math.min(len, Math.max(start + 1, Math.floor(endFrac * len)));
    let sum = 0;
    for (let i = start; i < end; i += 1) {
        sum += bins[i];
    }
    return sum / ((end - start) * 255);
};

export const useSpotifyVisualizerFeed = () => {
    const bridge = useMemo(() => getVisualizerBridge(), []);
    const [track, setTrack] = useState<SpotifyFeedTrack | null>(null);
    const [connectionStatus, setConnectionStatus] = useState<VisualizerBridgeStatus>('connecting');
    const [lyrics, setLyrics] = useState<LyricData | null>(null);
    const [lyricLookupState, setLyricLookupState] = useState<LyricLookupState>('idle');
    const [currentLineIndex, setCurrentLineIndex] = useState(-1);
    const [loopbackActive, setLoopbackActive] = useState(false);

    const currentTime = useMotionValue(0);
    const audioPower = useMotionValue(0);
    const bass = useMotionValue(0);
    const lowMid = useMotionValue(0);
    const mid = useMotionValue(0);
    const vocal = useMotionValue(0);
    const treble = useMotionValue(0);
    const spectrum = useMotionValue<Uint8Array<ArrayBuffer>>(EMPTY_SPECTRUM);
    const audioBands = useMemo<AudioBands>(() => ({
        bass,
        lowMid,
        mid,
        vocal,
        treble,
        spectrum,
    }), [bass, lowMid, mid, spectrum, treble, vocal]);

    const clockRef = useRef({
        positionSec: 0,
        durationSec: 0,
        anchoredAtMs: Date.now(),
        playing: false,
    });
    const activeTrackKeyRef = useRef('');
    const lyricRequestSeqRef = useRef(0);
    const coverRequestSeqRef = useRef(0);
    const linesRef = useRef<Line[]>(NO_LYRIC_LINES);
    const currentLineIndexRef = useRef(-1);
    const audioAnalyserRef = useRef<{
        analyser: AnalyserNode;
        bins: Uint8Array<ArrayBuffer>;
        spectrumOut: Uint8Array<ArrayBuffer>;
        ctx: AudioContext;
        stream: MediaStream;
    } | null>(null);

    linesRef.current = lyrics?.lines?.length ? lyrics.lines : NO_LYRIC_LINES;

    const loadLyricsForTrack = useCallback(async (target: SpotifyFeedTrack, force = false) => {
        if (!force && activeTrackKeyRef.current === target.key) return;
        activeTrackKeyRef.current = target.key;
        const seq = lyricRequestSeqRef.current + 1;
        lyricRequestSeqRef.current = seq;
        setLyrics(null);
        setCurrentLineIndex(-1);
        currentLineIndexRef.current = -1;
        setLyricLookupState('loading');

        try {
            const query = {
                artist: target.artist,
                title: target.title,
                album: target.album || undefined,
                durationMs: target.durationSec > 0 ? Math.round(target.durationSec * 1000) : undefined,
            };
            const result = bridge
                ? await bridge.fetchLyrics(query)
                : await fetchLyricsDirectInBrowser(query);
            if (lyricRequestSeqRef.current !== seq) return;
            const parsed = await parseLyricsPayload(result, target.durationSec);
            if (lyricRequestSeqRef.current !== seq) return;
            setLyrics(parsed);
            setLyricLookupState(parsed?.lines?.length ? 'found' : 'not-found');
        } catch (error) {
            console.warn('[VisualizerEdition] Lyric lookup failed:', error);
            if (lyricRequestSeqRef.current === seq) {
                setLyricLookupState('error');
            }
        }
    }, [bridge]);

    const resolveMissingCover = useCallback(async (target: SpotifyFeedTrack) => {
        if (target.coverUrl || !bridge?.fetchCover) return;
        const seq = coverRequestSeqRef.current + 1;
        coverRequestSeqRef.current = seq;
        try {
            const url = await bridge.fetchCover({ artist: target.artist, title: target.title });
            if (coverRequestSeqRef.current !== seq || !url) return;
            setTrack(prev => (prev && prev.key === target.key && !prev.coverUrl ? { ...prev, coverUrl: url } : prev));
        } catch {
            // Optional fallback.
        }
    }, [bridge]);

    const applyIncomingTrack = useCallback((raw: VisualizerBridgeTrack | null | undefined) => {
        if (raw?.status) {
            setConnectionStatus(raw.status);
        }
        const normalized = normalizeTrack(raw);
        if (!normalized) {
            if (activeTrackKeyRef.current !== '') {
                activeTrackKeyRef.current = '';
                clockRef.current = { positionSec: 0, durationSec: 0, anchoredAtMs: Date.now(), playing: false };
                setTrack(null);
                setLyrics(null);
                setLyricLookupState('idle');
                setCurrentLineIndex(-1);
                currentLineIndexRef.current = -1;
            }
            return;
        }

        const nowMs = Date.now();
        const incomingPosSec = Math.max(0, (raw?.progressMs || 0) / 1000);
        const currentAnchor = clockRef.current;
        const extrapolated = currentAnchor.playing
            ? currentAnchor.positionSec + Math.max(0, (nowMs - currentAnchor.anchoredAtMs) / 1000)
            : currentAnchor.positionSec;
        const trackChanged = normalized.key !== activeTrackKeyRef.current;

        if (trackChanged || Math.abs(incomingPosSec - extrapolated) > 1.2 || currentAnchor.playing !== normalized.playing) {
            clockRef.current = {
                positionSec: incomingPosSec,
                durationSec: normalized.durationSec,
                anchoredAtMs: nowMs,
                playing: normalized.playing,
            };
        } else if (normalized.durationSec > 0) {
            clockRef.current.durationSec = normalized.durationSec;
        }

        setTrack(prev => {
            if (!prev || prev.key !== normalized.key) return normalized;
            return {
                ...normalized,
                coverUrl: normalized.coverUrl ?? prev.coverUrl,
            };
        });

        if (trackChanged) {
            void loadLyricsForTrack(normalized, true);
            if (!normalized.coverUrl) {
                void resolveMissingCover(normalized);
            }
        }
    }, [loadLyricsForTrack, resolveMissingCover]);

    // Subscribe to Electron VisualizerBridge, or fall back to browser NowPlaying WS.
    useEffect(() => {
        if (bridge) {
            let disposed = false;
            const poll = () => {
                void bridge.getTrack().then(raw => {
                    if (!disposed) applyIncomingTrack(raw);
                }).catch(() => {
                    if (!disposed) setConnectionStatus('error');
                });
            };

            const offTrack = bridge.onTrack(payload => {
                if (!disposed) applyIncomingTrack(payload);
            });
            const offStatus = bridge.onStatus(status => {
                if (!disposed) setConnectionStatus(status);
            });

            poll();
            const timer = window.setInterval(poll, TRACK_POLL_INTERVAL_MS);
            return () => {
                disposed = true;
                window.clearInterval(timer);
                offTrack();
                offStatus();
            };
        }

        const provider = new NowPlayingProvider({
            onConnectionStatusChange: status => {
                setConnectionStatus(status === 'connected' ? 'connected' : status === 'connecting' ? 'connecting' : 'error');
            },
            onTrack: snap => {
                if (!snap) {
                    applyIncomingTrack(null);
                    return;
                }
                const snapAny = provider.getSnapshot();
                applyIncomingTrack({
                    title: snap.title,
                    artist: snap.artist,
                    album: snap.album,
                    coverUrl: snap.coverUrl,
                    durationMs: snap.durationMs ?? 0,
                    progressMs: snapAny.progressMs,
                    playing: !snapAny.isPaused,
                    status: 'connected',
                    source: 'now-playing',
                });
            },
            onPauseState: isPaused => {
                const snapAny = provider.getSnapshot();
                if (!snapAny.track) return;
                applyIncomingTrack({
                    title: snapAny.track.title,
                    artist: snapAny.track.artist,
                    album: snapAny.track.album,
                    coverUrl: snapAny.track.coverUrl,
                    durationMs: snapAny.track.durationMs ?? 0,
                    progressMs: snapAny.progressMs,
                    playing: !isPaused,
                    status: 'connected',
                    source: 'now-playing',
                });
            },
            onProgress: ({ progressMs }) => {
                const snapAny = provider.getSnapshot();
                if (!snapAny.track) return;
                applyIncomingTrack({
                    title: snapAny.track.title,
                    artist: snapAny.track.artist,
                    album: snapAny.track.album,
                    coverUrl: snapAny.track.coverUrl,
                    durationMs: snapAny.track.durationMs ?? 0,
                    progressMs,
                    playing: !snapAny.isPaused,
                    status: 'connected',
                    source: 'now-playing',
                });
            },
        });
        provider.start();
        return () => provider.stop();
    }, [applyIncomingTrack, bridge]);

    // Prefer a real desktop loopback input; never silently fall back to a microphone.
    useEffect(() => {
        if (!bridge || !navigator.mediaDevices?.enumerateDevices) return undefined;
        let cancelled = false;
        void navigator.mediaDevices.enumerateDevices().then(devices => {
            if (cancelled) return;
            const loopback = devices.find(device => (
                device.kind === 'audioinput' && LOOPBACK_DEVICE_PATTERN.test(device.label || '')
            ));
            if (!loopback) return;
            return navigator.mediaDevices.getUserMedia({
                audio: {
                    deviceId: { exact: loopback.deviceId },
                    echoCancellation: false,
                    noiseSuppression: false,
                    autoGainControl: false,
                },
            }).then(stream => {
                if (cancelled) {
                    stream.getTracks().forEach(t => t.stop());
                    return;
                }
                const ctx = new AudioContext();
                const source = ctx.createMediaStreamSource(stream);
                const analyser = ctx.createAnalyser();
                analyser.fftSize = 256;
                analyser.smoothingTimeConstant = 0.75;
                source.connect(analyser);
                audioAnalyserRef.current = {
                    analyser,
                    bins: new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount)),
                    spectrumOut: new Uint8Array(new ArrayBuffer(64)),
                    ctx,
                    stream,
                };
                setLoopbackActive(true);
            });
        }).catch(() => {
            if (!cancelled) setLoopbackActive(false);
        });

        return () => {
            cancelled = true;
            const current = audioAnalyserRef.current;
            audioAnalyserRef.current = null;
            if (current) {
                current.stream.getTracks().forEach(t => t.stop());
                void current.ctx.close().catch(() => {});
            }
        };
    }, [bridge]);

    // 60fps lyric clock + audio-reactive bands loop.
    useEffect(() => {
        let frameId = 0;
        const synthSpectrum = new Uint8Array(new ArrayBuffer(64));

        const tick = (nowPerf: number) => {
            const nowMs = Date.now();
            const anchor = clockRef.current;
            let timeSec = anchor.positionSec;
            if (anchor.playing) {
                timeSec += Math.max(0, (nowMs - anchor.anchoredAtMs) / 1000);
                if (anchor.durationSec > 0) {
                    timeSec = Math.min(anchor.durationSec, timeSec);
                }
            }
            currentTime.set(timeSec);

            const lines = linesRef.current;
            const nextIndex = lines.length > 0 ? findLatestActiveLineIndex(lines, timeSec) : -1;
            if (nextIndex !== currentLineIndexRef.current) {
                currentLineIndexRef.current = nextIndex;
                setCurrentLineIndex(nextIndex);
            }

            const analyserState = audioAnalyserRef.current;
            let usedLoopback = false;
            if (analyserState) {
                analyserState.analyser.getByteFrequencyData(analyserState.bins);
                const b = averageBand(analyserState.bins, 0, 0.08);
                const lm = averageBand(analyserState.bins, 0.08, 0.22);
                const m = averageBand(analyserState.bins, 0.22, 0.45);
                const v = averageBand(analyserState.bins, 0.16, 0.42);
                const tr = averageBand(analyserState.bins, 0.45, 0.85);
                const avg = (b + lm + m + tr) * 0.25;
                if (avg > 0.002) {
                    usedLoopback = true;
                    bass.set(b);
                    lowMid.set(lm);
                    mid.set(m);
                    vocal.set(v);
                    treble.set(tr);
                    audioPower.set(Math.min(1, avg * 1.35));
                    for (let i = 0; i < 64; i += 1) {
                        const binIdx = Math.floor((i * analyserState.bins.length) / 64);
                        analyserState.spectrumOut[i] = analyserState.bins[binIdx] ?? 0;
                    }
                    spectrum.set(analyserState.spectrumOut);
                }
            }

            if (!usedLoopback) {
                if (anchor.playing) {
                    const beat = timeSec * 2.05;
                    const pulse = 0.5 + 0.5 * Math.sin(beat * Math.PI);
                    const b = 0.22 + 0.28 * Math.pow(pulse, 2);
                    const lm = 0.2 + 0.22 * (0.5 + 0.5 * Math.sin(nowPerf / 310));
                    const m = 0.18 + 0.2 * (0.5 + 0.5 * Math.cos(nowPerf / 270));
                    const v = 0.22 + 0.24 * (0.5 + 0.5 * Math.sin(timeSec * 3.1));
                    const tr = 0.14 + 0.18 * (0.5 + 0.5 * Math.sin(nowPerf / 190));
                    bass.set(b);
                    lowMid.set(lm);
                    mid.set(m);
                    vocal.set(v);
                    treble.set(tr);
                    audioPower.set((b + lm + m + v + tr) / 5);
                    for (let i = 0; i < 64; i += 1) {
                        const wave = 0.5 + 0.5 * Math.sin(i * 0.35 + beat * 2.1);
                        const shimmer = 0.5 + 0.5 * Math.sin(nowPerf / 240 + i * 0.19);
                        synthSpectrum[i] = Math.round(Math.min(255, (0.16 + wave * 0.45 + shimmer * 0.25) * 255));
                    }
                    spectrum.set(synthSpectrum);
                } else {
                    bass.set(0.05);
                    lowMid.set(0.05);
                    mid.set(0.05);
                    vocal.set(0.05);
                    treble.set(0.04);
                    audioPower.set(0.05);
                    synthSpectrum.fill(10);
                    spectrum.set(synthSpectrum);
                }
            }

            frameId = window.requestAnimationFrame(tick);
        };

        frameId = window.requestAnimationFrame(tick);
        return () => window.cancelAnimationFrame(frameId);
    }, [audioPower, bass, currentTime, lowMid, mid, spectrum, treble, vocal]);

    const refreshLyrics = useCallback(() => {
        if (track) {
            void loadLyricsForTrack(track, true);
        }
    }, [loadLyricsForTrack, track]);

    return {
        bridge,
        track,
        connectionStatus,
        lyrics,
        lyricLookupState,
        currentTime,
        currentLineIndex,
        audioPower,
        audioBands,
        loopbackActive,
        refreshLyrics,
    };
};
