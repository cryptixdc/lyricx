import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    Compass,
    Disc3,
    ExternalLink,
    FileMusic,
    FolderUp,
    Lock,
    MonitorSmartphone,
    Pause,
    Play,
    Radio,
    Search,
    SkipBack,
    SkipForward,
    SlidersHorizontal,
    Sparkles,
    Tv2,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import VisualizerRenderer from '../components/visualizer/VisualizerRenderer';
import { VISUALIZER_REGISTRY, getVisualizerModeLabel } from '../components/visualizer/registry';
import { VisualizerModeGlyph } from '../components/visualizer/modeGlyphs';
import { useVisualizerBackgroundConfig } from '../components/visualizer/useVisualizerBackgroundConfig';
import { useVisualizerStyleAssets } from '../components/visualizer/useVisualizerStyleAssets';
import { useVisualizerTunings } from '../components/visualizer/useVisualizerTunings';
import { buildVisualizerTheme } from '../components/app/presentation/buildVisualizerTheme';
import { buildBuiltinDualTheme } from '../hooks/themeControllerState';
import { getStoredString } from '../stores/storagePrimitives';
import { useThemeSettingsStore } from '../stores/useThemeSettingsStore';
import { useTypographySettingsStore } from '../stores/useTypographySettingsStore';
import { useVisualizerSettingsStore } from '../stores/useVisualizerSettingsStore';
import { NO_LYRIC_LINES } from '../utils/lyrics/noLyricLines';
import AodSetupPanel from './aod/AodSetupPanel';
import AodStage from './aod/AodStage';
import {
    loadAodConfig,
    saveAodConfig,
    shouldAutoEnterAod,
    type AodBatteryState,
    type AodConfig,
} from './aod/aodModel';
import {
    addPluginListener,
    getAodPlugin,
    getCapAppPlugin,
    getCompanionPlugin,
    getMediaLibraryPlugin,
    readNativeCapabilities,
    subscribeBatteryState,
    type NativeAodCapabilities,
    type PluginListenerHandle,
} from './nativeBridge';
import { MobileVisualizerSheet } from './MobileVisualizerSheet';
import { OFFLINE_STUDIO_TRACKS, type OfflineStudioTrack } from './offlineStudioTracks';
import { useMobileEngine } from './useMobileEngine';

// src/mobile/MobileApp.tsx
// Unified Capacitor mobile application with Local Hi-Fi Library, Stream Explore, Companion Sync,
// full 20-style LYRICX Visualizer Stage, Android Lockscreen mode, and OLED Always-On Display (AOD).

type MobileTab = 'explore' | 'library' | 'stage' | 'aod';

const MobileApp: React.FC = () => {
    const { t, i18n } = useTranslation();
    const [tab, setTab] = useState<MobileTab>('explore');
    const [searchInput, setSearchInput] = useState('english chartbusters');
    const [showVideoStage, setShowVideoStage] = useState(false);
    const [studioSheetOpen, setStudioSheetOpen] = useState(false);
    const [lockscreenMode, setLockscreenMode] = useState(false);

    // OLED Always-On Display state
    const [aodConfig, setAodConfig] = useState<AodConfig>(loadAodConfig);
    const [aodOpen, setAodOpen] = useState(false);
    const [isProximityNear, setIsProximityNear] = useState(false);
    const [battery, setBattery] = useState<AodBatteryState>({ levelPct: 85, charging: false });
    const [capabilities, setCapabilities] = useState<NativeAodCapabilities>({
        available: false,
        canKeepScreenOn: false,
        hasProximitySensor: false,
        supportsDreamSettings: false,
        hasAudioPermission: false,
        hasNotificationListener: false,
    });

    const engine = useMobileEngine(i18n.language || 'en');

    const visualizerMode = useVisualizerSettingsStore(s => s.visualizerMode);
    const handleSetVisualizerMode = useVisualizerSettingsStore(s => s.handleSetVisualizerMode);
    const visualizerOpacity = useVisualizerSettingsStore(s => s.visualizerOpacity);
    const staticMode = useThemeSettingsStore(s => s.staticMode);
    const lyricsFontScale = useTypographySettingsStore(s => s.lyricsFontScale);
    const subtitleFontScale = useTypographySettingsStore(s => s.subtitleFontScale);

    const backgroundConfig = useVisualizerBackgroundConfig();
    const visualizerTunings = useVisualizerTunings();
    const styleAssets = useVisualizerStyleAssets();

    const dualTheme = useMemo(() => buildBuiltinDualTheme(), []);
    const { visualizerTheme, visualizerSubtitleTheme } = useMemo(() => buildVisualizerTheme({
        appStyle: {},
        theme: dualTheme.dark,
        lyricsFontStyle: 'sans',
        lyricsFontWeight: 700,
        lyricsCustomFontFamily: null,
        lyricsFontFallbackFamilies: [],
        subtitleFontInheritsLyrics: true,
        subtitleFontStyle: 'sans',
        subtitleFontWeight: 500,
        subtitleFontFamily: null,
        subtitleFontFallbackFamilies: [],
        visualizerMode,
    }), [dualTheme.dark, visualizerMode]);

    // Default initial mobile launch onto Kerala Munnar if user has not picked a style yet
    useEffect(() => {
        try {
            if (!getStoredString('visualizer_mode', '')) {
                handleSetVisualizerMode('kerala');
            }
        } catch {
            // Ignore restricted storage environments.
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- initialize Kerala Munnar once on mount when no mode is stored
    }, []);

    const aodOpenRef = useRef(aodOpen);
    const aodConfigRef = useRef(aodConfig);
    const batteryRef = useRef(battery);
    const playingRef = useRef(engine.playing);
    const tabRef = useRef(tab);
    const dismissedWhileChargingRef = useRef(false);
    const webWakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);

    aodOpenRef.current = aodOpen;
    aodConfigRef.current = aodConfig;
    batteryRef.current = battery;
    playingRef.current = engine.playing;
    tabRef.current = tab;

    const updateAodConfig = (patch: Partial<AodConfig>) => {
        if (patch.autoOnCharging) {
            dismissedWhileChargingRef.current = false;
        }
        setAodConfig(prev => {
            const next = { ...prev, ...patch };
            saveAodConfig(next);
            return next;
        });
    };

    const releaseWebWakeLock = useCallback(() => {
        const sentinel = webWakeLockRef.current;
        webWakeLockRef.current = null;
        if (sentinel) {
            void sentinel.release().catch(() => {});
        }
    }, []);

    const launchAod = useCallback(async () => {
        dismissedWhileChargingRef.current = false;
        setAodOpen(true);
        const cfg = aodConfigRef.current;
        const aod = getAodPlugin();
        if (aod?.enterAod) {
            await Promise.resolve(aod.enterAod({
                brightness: cfg.brightness,
                showOverLockscreen: cfg.showOverLockscreen,
                pocketShield: cfg.pocketShield,
            })).catch(() => {});
        } else if ('wakeLock' in navigator && !webWakeLockRef.current) {
            try {
                const sentinel = await navigator.wakeLock.request('screen');
                webWakeLockRef.current = sentinel;
            } catch {
                // Ignore unsupported wakeLock contexts.
            }
        }
    }, []);

    const exitAod = useCallback(async () => {
        if (batteryRef.current.charging) {
            dismissedWhileChargingRef.current = true;
        }
        setAodOpen(false);
        setIsProximityNear(false);
        releaseWebWakeLock();
        await Promise.resolve(getAodPlugin()?.exitAod?.()).catch(() => {});
    }, [releaseWebWakeLock]);

    // Refresh native capabilities on launch and whenever app regains focus (e.g. returning from Android Settings)
    useEffect(() => {
        const refreshCaps = () => {
            void readNativeCapabilities().then(setCapabilities).catch(() => {});
        };
        refreshCaps();
        const onVisibility = () => {
            if (document.visibilityState === 'visible') refreshCaps();
        };
        window.addEventListener('focus', refreshCaps);
        document.addEventListener('visibilitychange', onVisibility);
        return () => {
            window.removeEventListener('focus', refreshCaps);
            document.removeEventListener('visibilitychange', onVisibility);
        };
    }, []);

    // Battery state + edge-triggered auto-AOD while charging
    useEffect(() => {
        let wasCharging = false;
        return subscribeBatteryState((next) => {
            setBattery(next);
            if (!next.charging) {
                dismissedWhileChargingRef.current = false;
            }
            const chargingStarted = !wasCharging && next.charging;
            wasCharging = next.charging;
            if (
                !aodOpenRef.current
                && playingRef.current
                && !dismissedWhileChargingRef.current
                && chargingStarted
                && shouldAutoEnterAod(aodConfigRef.current, next)
            ) {
                void launchAod();
            }
        });
    }, [launchAod]);

    // Native proximity & hardware back handlers with strict disposed cleanup
    useEffect(() => {
        let disposed = false;
        const handles: PluginListenerHandle[] = [];
        const pushHandle = (h: PluginListenerHandle) => { handles.push(h); };
        const isDisposed = () => disposed;
        const aod = getAodPlugin();

        addPluginListener(aod, 'proximityChange', (payload) => {
            if (disposed || !payload || typeof payload !== 'object') return;
            setIsProximityNear(Boolean((payload as { near?: boolean }).near));
        }, pushHandle, isDisposed);

        addPluginListener(aod, 'backPressed', () => {
            if (!disposed && aodOpenRef.current) {
                void exitAod();
            }
        }, pushHandle, isDisposed);

        const capApp = getCapAppPlugin();
        addPluginListener(capApp, 'backButton', () => {
            if (disposed) return;
            if (aodOpenRef.current) {
                void exitAod();
                return;
            }
            if (tabRef.current === 'stage') {
                setTab('explore');
                return;
            }
            void Promise.resolve(capApp?.exitApp?.()).catch(() => {});
        }, pushHandle, isDisposed);

        return () => {
            disposed = true;
            handles.forEach(h => {
                try { void h.remove(); } catch { /* ignore */ }
            });
            releaseWebWakeLock();
        };
    }, [exitAod, releaseWebWakeLock]);

    const toggleLockscreenMode = useCallback(() => {
        setLockscreenMode(prev => {
            const next = !prev;
            void Promise.resolve(getAodPlugin()?.setLockscreenMode?.({ enabled: next })).catch(() => {});
            return next;
        });
    }, []);

    const launchOfflineStudioTrack = useCallback((track: OfflineStudioTrack) => {
        handleSetVisualizerMode(track.recommendedMode);
        void engine.playLocalTrack(track);
        setTab('stage');
    }, [engine, handleSetVisualizerMode]);

    const activeSourceLabel = engine.sourceMode === 'local'
        ? 'LOCAL HI-FI'
        : engine.sourceMode === 'companion'
            ? 'APP SYNC'
            : 'STREAM';

    return (
        <div className="relative h-screen w-screen bg-[#05050a] text-zinc-100 flex flex-col overflow-hidden select-none">
            {/* Hidden inline video player host (toggled onto visible box in Stage when watching video) */}
            <div
                className={
                    tab === 'stage' && showVideoStage && engine.activeTrack?.source === 'stream'
                        ? 'fixed top-[calc(4.5rem+env(safe-area-inset-top))] left-4 right-4 z-30 aspect-video rounded-2xl overflow-hidden border border-white/15 bg-black shadow-2xl'
                        : 'fixed w-px h-px opacity-0 pointer-events-none'
                }
            >
                <div id="mobileStreamMount" className="w-full h-full" />
            </div>

            {/* Top Bar */}
            <header className="shrink-0 z-20 flex items-center justify-between px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 border-b border-white/10 bg-[#05050a]/96">
                <div className="flex items-center gap-2.5">
                    <img
                        src="./icon.svg"
                        alt="LyricXY"
                        className="w-8 h-8 rounded-lg border border-white/15 bg-[#0e0b1a] object-contain"
                    />
                    <div>
                        <p className="text-sm font-bold tracking-wide leading-none">LyricXY</p>
                        <p className="text-[10px] font-mono text-cyan-300/80 uppercase tracking-widest mt-0.5">
                            {activeSourceLabel}
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={toggleLockscreenMode}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold ${
                            lockscreenMode
                                ? 'border-violet-400 bg-violet-500/20 text-violet-200'
                                : 'border-white/15 bg-white/5 text-zinc-300'
                        }`}
                        title="Keep Visualizer visible over Android Lockscreen"
                    >
                        <Lock className="w-3.5 h-3.5" />
                        <span>{lockscreenMode ? 'Lock ON' : 'Lockscreen'}</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => void launchAod()}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/15 text-emerald-300 text-xs font-semibold"
                    >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>OLED AOD</span>
                    </button>
                </div>
            </header>

            {/* Main Viewport */}
            <main className="flex-1 overflow-y-auto px-4 pt-3">
                {tab === 'explore' && (
                    <div className="space-y-4 pb-32">
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                void engine.searchCatalog(searchInput);
                            }}
                            className="flex items-center gap-2 rounded-2xl border border-white/15 bg-white/5 px-3 py-2"
                        >
                            <Search className="w-4 h-4 text-zinc-400 shrink-0" />
                            <input
                                type="search"
                                value={searchInput}
                                onChange={(e) => setSearchInput(e.target.value)}
                                placeholder="Search songs, artists, albums…"
                                className="flex-1 bg-transparent text-sm text-white outline-none placeholder:text-zinc-500"
                            />
                            <button
                                type="submit"
                                className="px-3 py-1.5 rounded-xl bg-cyan-400 text-zinc-950 text-xs font-bold"
                            >
                                Go
                            </button>
                        </form>

                        <div className="flex gap-2 overflow-x-auto pb-1">
                            {['english chartbusters', 'malayalam hits', 'synthwave', 'lofi beats'].map(preset => (
                                <button
                                    key={preset}
                                    type="button"
                                    onClick={() => {
                                        setSearchInput(preset);
                                        void engine.searchCatalog(preset);
                                    }}
                                    className="shrink-0 px-3 py-1.5 rounded-full border border-white/10 bg-white/[0.04] text-xs font-medium text-zinc-300 capitalize"
                                >
                                    {preset}
                                </button>
                            ))}
                        </div>

                        <div className="rounded-2xl border border-cyan-400/25 bg-[#090d1a] p-3 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                                <div>
                                    <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                                        Offline Hi-Fi Studio Pack · Instant 60fps Stage
                                    </p>
                                    <p className="text-[11px] text-zinc-400">
                                        Zero-network lossless audio + word-timed lyrics (Munnar 3D, Alleppey, Hanabi &amp; Sonnet)
                                    </p>
                                </div>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                {OFFLINE_STUDIO_TRACKS.map((track) => {
                                    const active = engine.activeTrack?.id === track.id;
                                    return (
                                        <button
                                            key={track.id}
                                            type="button"
                                            onClick={() => launchOfflineStudioTrack(track)}
                                            className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-colors ${
                                                active
                                                    ? 'border-cyan-400 bg-cyan-500/20 text-white'
                                                    : 'border-white/10 bg-white/[0.04] text-zinc-200'
                                            }`}
                                        >
                                            <div className="min-w-0">
                                                <p className="text-xs font-semibold truncate">{track.title}</p>
                                                <p className="text-[10px] text-cyan-300/80 uppercase tracking-wider truncate">
                                                    {getVisualizerModeLabel(track.recommendedMode, t)}
                                                </p>
                                            </div>
                                            <Play className="w-3.5 h-3.5 shrink-0 fill-current text-cyan-300" />
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {engine.streamError && (
                            <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-400/25 rounded-xl px-3 py-2">
                                {engine.streamError}
                            </p>
                        )}
                        {engine.streamLoading && (
                            <p className="text-xs text-zinc-400 text-center py-6">Searching catalog…</p>
                        )}

                        <div className="space-y-2">
                            {engine.streamTracks.map(track => {
                                const isCurrent = engine.activeTrack?.id === track.id;
                                return (
                                    <button
                                        key={track.id}
                                        type="button"
                                        onClick={() => {
                                            engine.playStreamTrack(track);
                                            setTab('stage');
                                        }}
                                        className={`w-full flex items-center gap-3 p-2.5 rounded-2xl border text-left transition-colors ${
                                            isCurrent
                                                ? 'border-cyan-400/60 bg-cyan-500/10'
                                                : 'border-white/10 bg-white/[0.03]'
                                        }`}
                                    >
                                        <img
                                            src={track.thumbUrl || './icon.svg'}
                                            alt=""
                                            className="w-12 h-12 rounded-xl object-cover bg-zinc-900 shrink-0"
                                        />
                                        <div className="flex-1 min-w-0">
                                            <p className="text-sm font-semibold truncate text-white">{track.title}</p>
                                            <p className="text-xs text-zinc-400 truncate mt-0.5">
                                                {track.artist}{track.durationText ? ` · ${track.durationText}` : ''}
                                            </p>
                                        </div>
                                        <span className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center shrink-0">
                                            <Play className="w-3.5 h-3.5 fill-current" />
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                )}

                {tab === 'library' && (
                    <div className="space-y-4 pb-32">
                        <div className="rounded-2xl border border-white/10 bg-zinc-900/70 p-4 space-y-3">
                            <div className="flex items-center justify-between gap-2">
                                <div>
                                    <h2 className="text-sm font-bold text-white">Local Hi-Fi Storage &amp; Companion Sync</h2>
                                    <p className="text-xs text-zinc-400">Play downloaded tracks offline or mirror active music apps</p>
                                </div>
                                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-violet-500/20 border border-violet-400/40 text-violet-200 text-xs font-semibold cursor-pointer">
                                    <FolderUp className="w-3.5 h-3.5" />
                                    <span>Add Audio</span>
                                    <input
                                        type="file"
                                        accept="audio/*"
                                        multiple
                                        hidden
                                        onChange={(e) => engine.addBrowserAudioFiles(e.target.files)}
                                    />
                                </label>
                            </div>

                            <div className="flex flex-wrap gap-2">
                                <button
                                    type="button"
                                    onClick={() => void engine.refreshLocalLibrary()}
                                    className="px-3 py-1.5 rounded-xl border border-white/15 bg-white/5 text-xs font-medium text-zinc-200"
                                >
                                    Scan Android MediaStore
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        engine.setSourceMode('companion');
                                        setTab('stage');
                                    }}
                                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium ${
                                        engine.sourceMode === 'companion'
                                            ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                                            : 'border-white/15 bg-white/5 text-zinc-200'
                                    }`}
                                >
                                    <Radio className="w-3.5 h-3.5" />
                                    <span>Listen to External Player</span>
                                </button>
                                <label className="px-3 py-1.5 rounded-xl border border-white/15 bg-white/5 text-xs font-medium text-zinc-200 cursor-pointer">
                                    Load .LRC File
                                    <input
                                        type="file"
                                        accept=".lrc,.txt"
                                        hidden
                                        onChange={(e) => {
                                            const f = e.target.files?.[0];
                                            if (f) void engine.applyLocalLrcFile(f);
                                        }}
                                    />
                                </label>
                            </div>
                        </div>

                        {engine.localTracks.length === 0 ? (
                            <p className="text-xs text-zinc-500 text-center py-8">
                                No local tracks scanned yet. Tap &ldquo;Scan Android MediaStore&rdquo; or add audio files above.
                            </p>
                        ) : (
                            <div className="space-y-2">
                                {engine.localTracks.map(track => (
                                    <button
                                        key={track.id}
                                        type="button"
                                        onClick={() => {
                                            void engine.playLocalTrack(track);
                                            setTab('stage');
                                        }}
                                        className="w-full flex items-center gap-3 p-2.5 rounded-2xl border border-white/10 bg-white/[0.03] text-left"
                                    >
                                        <div className="w-11 h-11 rounded-xl bg-violet-500/20 flex items-center justify-center shrink-0">
                                            <FileMusic className="w-5 h-5 text-violet-300" />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className="text-sm font-semibold truncate text-white">{track.title}</p>
                                            <p className="text-xs text-zinc-400 truncate">{track.artist} · {track.album}</p>
                                        </div>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {tab === 'stage' && (
                    <div className="relative h-full min-h-[420px] -mx-4 -mt-3 overflow-hidden">
                        <VisualizerRenderer
                            mode={visualizerMode}
                            animateStyleSwitch={true}
                            visualizerTunings={visualizerTunings}
                            currentTime={engine.currentTime}
                            duration={engine.activeTrack?.durationSec ?? 0}
                            currentLineIndex={engine.currentLineIndex}
                            lines={engine.lyrics?.lines?.length ? engine.lyrics.lines : NO_LYRIC_LINES}
                            theme={visualizerTheme}
                            subtitleTheme={visualizerSubtitleTheme}
                            isDaylight={false}
                            audioPower={engine.audioPower}
                            audioBands={engine.audioBands}
                            songTitle={engine.activeTrack?.title ?? 'LyricXY Stage'}
                            songArtist={engine.activeTrack?.artist ?? 'Select a track or sync an external app'}
                            songAlbum={engine.activeTrack?.album ?? null}
                            coverUrl={engine.activeTrack?.coverUrl ?? null}
                            showText={Boolean(engine.activeTrack)}
                            seed={engine.activeTrack?.id ?? `mobile-${visualizerMode}`}
                            staticMode={staticMode}
                            paused={!engine.playing || studioSheetOpen || aodOpen}
                            visualizerOpacity={visualizerOpacity}
                            background={backgroundConfig}
                            lyricsFontScale={lyricsFontScale}
                            subtitleFontScale={subtitleFontScale}
                            {...styleAssets}
                        />

                        {/* Floating Mobile Stage HUD (opaque dark surface avoids expensive Android backdrop-blur over WebGL) */}
                        <div className="fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-30 rounded-2xl border border-white/15 bg-[#090910]/94 p-3 space-y-2.5">
                            {engine.embedWarning && (
                                <div className="flex items-center justify-between gap-2 text-[11px] text-amber-200 bg-amber-500/15 border border-amber-400/25 rounded-lg px-2.5 py-1.5">
                                    <span>{engine.embedWarning}</span>
                                    <button
                                        type="button"
                                        onClick={engine.openActiveExternal}
                                        className="inline-flex items-center gap-1 font-semibold underline shrink-0"
                                    >
                                        Open <ExternalLink className="w-3 h-3" />
                                    </button>
                                </div>
                            )}

                            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                                <button
                                    type="button"
                                    onClick={() => setStudioSheetOpen(true)}
                                    className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-violet-400/60 bg-violet-500/20 text-violet-100"
                                >
                                    <SlidersHorizontal className="w-3 h-3" />
                                    <span>All {VISUALIZER_REGISTRY.length}</span>
                                </button>
                                {VISUALIZER_REGISTRY.map(entry => (
                                    <button
                                        key={entry.mode}
                                        type="button"
                                        onClick={() => handleSetVisualizerMode(entry.mode)}
                                        className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                                            visualizerMode === entry.mode
                                                ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                                                : 'border-white/10 text-zinc-300'
                                        }`}
                                    >
                                        <VisualizerModeGlyph mode={entry.mode} size={13} />
                                        <span>{getVisualizerModeLabel(entry.mode, t)}</span>
                                    </button>
                                ))}
                            </div>

                            <div className="flex items-center justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                    <p className="text-xs font-bold truncate text-white">
                                        {engine.activeTrack?.title ?? 'No active track'}
                                    </p>
                                    <p className="text-[11px] text-zinc-400 truncate">
                                        {engine.activeTrack?.artist ?? 'Search or sync background app'}
                                    </p>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                    {engine.activeTrack?.source === 'stream' && (
                                        <button
                                            type="button"
                                            onClick={() => setShowVideoStage(prev => !prev)}
                                            className={`p-2 rounded-full border ${
                                                showVideoStage ? 'border-cyan-400 text-cyan-300' : 'border-white/10 text-zinc-300'
                                            }`}
                                            aria-label="Toggle video embed"
                                        >
                                            <Tv2 className="w-4 h-4" />
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => engine.stepQueue(-1)}
                                        className="p-2 rounded-full bg-white/10 text-white"
                                        aria-label="Previous"
                                    >
                                        <SkipBack className="w-4 h-4" />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={engine.togglePlayPause}
                                        className="p-2.5 rounded-full bg-cyan-400 text-zinc-950"
                                        aria-label="Play or Pause"
                                    >
                                        {engine.playing ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => engine.stepQueue(1)}
                                        className="p-2 rounded-full bg-white/10 text-white"
                                        aria-label="Next"
                                    >
                                        <SkipForward className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {tab === 'aod' && (
                    <AodSetupPanel
                        config={aodConfig}
                        battery={battery}
                        capabilities={capabilities}
                        syncFilter={engine.syncFilter}
                        onSyncFilterChange={engine.setSyncFilter}
                        onConfigChange={updateAodConfig}
                        onRequestAudioPerm={() => void Promise.resolve(getMediaLibraryPlugin()?.requestAudioPermission?.()).then(() => void readNativeCapabilities().then(setCapabilities)).catch(() => {})}
                        onRequestListenerPerm={() => void getCompanionPlugin()?.requestPermission?.()}
                        onOpenDreamSettings={() => void getAodPlugin()?.openDreamSettings?.()}
                        onLaunchAod={() => void launchAod()}
                    />
                )}
            </main>

            {/* Mini Player when not on Stage */}
            {tab !== 'stage' && engine.activeTrack && (
                <div
                    onClick={() => setTab('stage')}
                    className="fixed inset-x-3 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 flex items-center justify-between gap-3 px-3 py-2 rounded-2xl border border-white/15 bg-[#0f101a]/96 shadow-xl cursor-pointer"
                >
                    <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold truncate text-white">{engine.activeTrack.title}</p>
                        <p className="text-[11px] text-zinc-400 truncate">{engine.activeTrack.artist}</p>
                    </div>
                    <button
                        type="button"
                        onClick={(e) => {
                            e.stopPropagation();
                            engine.togglePlayPause();
                        }}
                        className="p-2 rounded-full bg-cyan-400 text-zinc-950 shrink-0"
                        aria-label="Toggle playback"
                    >
                        {engine.playing ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                    </button>
                </div>
            )}

            {/* Bottom 4-Tab Bar */}
            <nav className="shrink-0 z-40 grid grid-cols-4 border-t border-white/10 bg-[#05050a]/96 pb-[env(safe-area-inset-bottom)]">
                {[
                    { id: 'explore' as const, label: 'Explore', Icon: Compass },
                    { id: 'library' as const, label: 'Library', Icon: FileMusic },
                    { id: 'stage' as const, label: 'Visualizer', Icon: Disc3 },
                    { id: 'aod' as const, label: 'AOD Setup', Icon: MonitorSmartphone },
                ].map(({ id, label, Icon }) => {
                    const active = tab === id;
                    return (
                        <button
                            key={id}
                            type="button"
                            onClick={() => setTab(id)}
                            className={`flex flex-col items-center justify-center py-2.5 gap-1 text-[10px] font-semibold ${
                                active ? 'text-cyan-300' : 'text-zinc-500'
                            }`}
                        >
                            <Icon className="w-4 h-4" />
                            <span>{label}</span>
                        </button>
                    );
                })}
            </nav>

            <MobileVisualizerSheet
                open={studioSheetOpen}
                onClose={() => setStudioSheetOpen(false)}
                theme={dualTheme.dark}
                visualizerMode={visualizerMode}
                visualizerTunings={visualizerTunings}
                backgroundConfig={backgroundConfig}
            />

            <AodStage
                open={aodOpen}
                config={aodConfig}
                battery={battery}
                isProximityNear={isProximityNear}
                trackTitle={engine.activeTrack?.title ?? ''}
                trackArtist={engine.activeTrack?.artist ?? ''}
                sourceLabel={activeSourceLabel}
                playing={engine.playing}
                lines={engine.lyrics?.lines ?? []}
                currentTime={engine.currentTime}
                audioPower={engine.audioPower}
                onExit={() => void exitAod()}
            />
        </div>
    );
};

export default MobileApp;
