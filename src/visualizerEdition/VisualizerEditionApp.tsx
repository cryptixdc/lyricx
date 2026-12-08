import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Maximize2, Minimize2, Music2, Palette, Pin, PinOff, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';
import VisualizerRenderer from '../components/visualizer/VisualizerRenderer';
import { VisualizerModeGlyph } from '../components/visualizer/modeGlyphs';
import { VISUALIZER_REGISTRY, getVisualizerModeLabel } from '../components/visualizer/registry';
import { useVisualizerBackgroundConfig } from '../components/visualizer/useVisualizerBackgroundConfig';
import { useVisualizerStyleAssets } from '../components/visualizer/useVisualizerStyleAssets';
import { useVisualizerTunings } from '../components/visualizer/useVisualizerTunings';
import { buildVisualizerTheme } from '../components/app/presentation/buildVisualizerTheme';
import { buildBuiltinDualTheme } from '../hooks/themeControllerState';
import { useThemeSettingsStore } from '../stores/useThemeSettingsStore';
import { useTypographySettingsStore } from '../stores/useTypographySettingsStore';
import { useVisualizerSettingsStore } from '../stores/useVisualizerSettingsStore';
import { extractColors } from '../utils/colorExtractor';
import { NO_LYRIC_LINES } from '../utils/lyrics/noLyricLines';
import type { DualTheme } from '../types';
import { useSpotifyVisualizerFeed } from './useSpotifyVisualizerFeed';
import VisualizerStyleDrawer from './VisualizerStyleDrawer';

// src/visualizerEdition/VisualizerEditionApp.tsx
// Root shell for the standalone Spotify-driven LYRICX Visualizer Edition, mounting
// VisualizerRenderer with all 19 styles, animated backgrounds, and a floating style HUD.

const HUD_IDLE_HIDE_MS = 3500;

const VisualizerEditionApp: React.FC = () => {
    const { t } = useTranslation();
    const {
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
    } = useSpotifyVisualizerFeed();

    const visualizerMode = useVisualizerSettingsStore(state => state.visualizerMode);
    const visualizerOpacity = useVisualizerSettingsStore(state => state.visualizerOpacity);
    const handleSetVisualizerMode = useVisualizerSettingsStore(state => state.handleSetVisualizerMode);
    const isDaylight = useThemeSettingsStore(state => state.isDaylight);
    const setDaylightPreference = useThemeSettingsStore(state => state.setDaylightPreference);
    const staticMode = useThemeSettingsStore(state => state.staticMode);

    const typography = useTypographySettingsStore(useShallow(state => ({
        lyricsFontScale: state.lyricsFontScale,
        subtitleFontScale: state.subtitleFontScale,
        subtitleOverlayOpacity: state.subtitleOverlayOpacity,
        subtitleOverlayBackground: state.subtitleOverlayBackground,
        subtitleUpcomingLyricsBlur: state.subtitleUpcomingLyricsBlur,
        showHarmonySubtitle: state.showHarmonySubtitle,
        harmonySubtitleBackground: state.harmonySubtitleBackground,
        showSubtitleTranslation: state.showSubtitleTranslation,
        subtitleContentMode: state.subtitleContentMode,
        subtitleOverlayLayout: state.subtitleOverlayLayout,
        lyricsFontStyle: state.lyricsFontStyle,
        lyricsFontWeight: state.lyricsFontWeight,
        lyricsCustomFont: state.lyricsCustomFont,
        lyricsFontFallbackFamilies: state.lyricsFontFallbackFamilies,
        subtitleFontInheritsLyrics: state.subtitleFontInheritsLyrics,
        subtitleFontStyle: state.subtitleFontStyle,
        subtitleFontWeight: state.subtitleFontWeight,
        subtitleFontFamily: state.subtitleFontFamily,
        subtitleFontFallbackFamilies: state.subtitleFontFallbackFamilies,
    })));

    const backgroundConfig = useVisualizerBackgroundConfig();
    const visualizerTunings = useVisualizerTunings();
    const styleAssets = useVisualizerStyleAssets();

    const [dualTheme, setDualTheme] = useState<DualTheme>(() => buildBuiltinDualTheme());
    const [drawerOpen, setDrawerOpen] = useState(false);
    const [hudVisible, setHudVisible] = useState(true);
    const [alwaysOnTop, setAlwaysOnTop] = useState(false);
    const [fullScreen, setFullScreen] = useState(false);
    const idleTimerRef = useRef<number | null>(null);

    const coverUrl = track?.coverUrl ?? null;

    useEffect(() => {
        let cancelled = false;
        if (!coverUrl) {
            setDualTheme(buildBuiltinDualTheme());
            return () => { cancelled = true; };
        }
        void extractColors(coverUrl, 5)
            .then(colors => {
                if (!cancelled) {
                    setDualTheme(buildBuiltinDualTheme({ coverColors: colors }));
                }
            })
            .catch(() => {
                if (!cancelled) setDualTheme(buildBuiltinDualTheme());
            });
        return () => { cancelled = true; };
    }, [coverUrl]);

    useEffect(() => {
        if (!bridge?.getWindowState) return;
        void bridge.getWindowState().then(state => {
            if (!state) return;
            setAlwaysOnTop(state.alwaysOnTop);
            setFullScreen(state.fullScreen);
        }).catch(() => {});
        const offWindowState = bridge.onWindowState?.(state => {
            setAlwaysOnTop(state.alwaysOnTop);
            setFullScreen(state.fullScreen);
        });
        return () => { offWindowState?.(); };
    }, [bridge]);

    const rawTheme = isDaylight ? dualTheme.light : dualTheme.dark;
    const { visualizerTheme, visualizerSubtitleTheme } = useMemo(() => buildVisualizerTheme({
        appStyle: {},
        theme: rawTheme,
        lyricsFontStyle: typography.lyricsFontStyle,
        lyricsFontWeight: typography.lyricsFontWeight,
        lyricsCustomFontFamily: typography.lyricsCustomFont?.family ?? null,
        lyricsFontFallbackFamilies: typography.lyricsFontFallbackFamilies,
        subtitleFontInheritsLyrics: typography.subtitleFontInheritsLyrics,
        subtitleFontStyle: typography.subtitleFontStyle,
        subtitleFontWeight: typography.subtitleFontWeight,
        subtitleFontFamily: typography.subtitleFontFamily,
        subtitleFontFallbackFamilies: typography.subtitleFontFallbackFamilies,
        visualizerMode,
    }), [rawTheme, typography, visualizerMode]);

    const cycleStyle = useCallback((delta: number) => {
        const count = VISUALIZER_REGISTRY.length;
        if (count === 0) return;
        const idx = VISUALIZER_REGISTRY.findIndex(entry => entry.mode === visualizerMode);
        const nextIdx = ((idx < 0 ? 0 : idx) + delta + count) % count;
        handleSetVisualizerMode(VISUALIZER_REGISTRY[nextIdx].mode);
    }, [handleSetVisualizerMode, visualizerMode]);

    const toggleAlwaysOnTop = useCallback(() => {
        if (!bridge?.setAlwaysOnTop) return;
        void bridge.setAlwaysOnTop(!alwaysOnTop).then(next => setAlwaysOnTop(Boolean(next))).catch(() => {});
    }, [alwaysOnTop, bridge]);

    const toggleFullscreen = useCallback(() => {
        if (bridge?.toggleFullscreen) {
            void bridge.toggleFullscreen().then(next => setFullScreen(Boolean(next))).catch(() => {});
            return;
        }
        if (document.fullscreenElement) {
            void document.exitFullscreen().then(() => setFullScreen(false)).catch(() => {});
        } else {
            void document.documentElement.requestFullscreen().then(() => setFullScreen(true)).catch(() => {});
        }
    }, [bridge]);

    const revealHud = useCallback(() => {
        setHudVisible(true);
        if (idleTimerRef.current !== null) {
            window.clearTimeout(idleTimerRef.current);
            idleTimerRef.current = null;
        }
        if (track?.playing && !drawerOpen) {
            idleTimerRef.current = window.setTimeout(() => {
                setHudVisible(false);
            }, HUD_IDLE_HIDE_MS);
        }
    }, [drawerOpen, track?.playing]);

    useEffect(() => {
        revealHud();
        return () => {
            if (idleTimerRef.current !== null) {
                window.clearTimeout(idleTimerRef.current);
            }
        };
    }, [revealHud]);

    useEffect(() => {
        if (!bridge?.onCycleStyle) return;
        return bridge.onCycleStyle(delta => {
            cycleStyle(delta);
            revealHud();
        });
    }, [bridge, cycleStyle, revealHud]);

    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            const target = event.target as HTMLElement | null;
            if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
                return;
            }
            revealHud();
            if (event.key === 'ArrowRight' || event.key === ']') {
                event.preventDefault();
                cycleStyle(1);
            } else if (event.key === 'ArrowLeft' || event.key === '[') {
                event.preventDefault();
                cycleStyle(-1);
            } else if (event.key === 's' || event.key === 'S') {
                event.preventDefault();
                setDrawerOpen(prev => !prev);
            } else if (event.key === 'Escape' && drawerOpen) {
                setDrawerOpen(false);
            } else if (event.key === 'f' || event.key === 'F') {
                event.preventDefault();
                toggleFullscreen();
            } else if (event.key === 't' || event.key === 'T') {
                event.preventDefault();
                setDaylightPreference(!isDaylight);
            } else if (event.key === 'r' || event.key === 'R') {
                event.preventDefault();
                refreshLyrics();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [cycleStyle, drawerOpen, isDaylight, refreshLyrics, revealHud, setDaylightPreference, toggleFullscreen]);

    const showBar = hudVisible || drawerOpen || !track?.playing;
    const pillSurface = isDaylight
        ? 'bg-white/75 text-zinc-900 border-zinc-900/12 shadow-lg'
        : 'bg-zinc-950/68 text-zinc-100 border-white/15 shadow-lg';
    const buttonHover = isDaylight ? 'hover:bg-zinc-900/10' : 'hover:bg-white/10';

    const statusText = useMemo(() => {
        if (!track) {
            return connectionStatus === 'connecting'
                ? t('visualizerEdition.connecting')
                : t('visualizerEdition.waitingForSpotify');
        }
        if (lyricLookupState === 'loading') return t('visualizerEdition.findingLyrics');
        if (lyricLookupState === 'not-found') return t('visualizerEdition.noLyricsFound');
        if (lyricLookupState === 'error') return t('visualizerEdition.lyricsLookupError');
        return loopbackActive ? t('visualizerEdition.loopbackMode') : t('visualizerEdition.timingMode');
    }, [connectionStatus, loopbackActive, lyricLookupState, t, track]);

    return (
        <div
            className="relative w-screen h-screen overflow-hidden select-none"
            style={{
                backgroundColor: visualizerTheme.backgroundColor,
                color: visualizerTheme.primaryColor,
            }}
            onMouseMove={revealHud}
            onPointerDown={revealHud}
        >
            <VisualizerRenderer
                mode={visualizerMode}
                animateStyleSwitch={true}
                visualizerTunings={visualizerTunings}
                currentTime={currentTime}
                duration={track?.durationSec ?? 0}
                currentLineIndex={currentLineIndex}
                lines={lyrics?.lines?.length ? lyrics.lines : NO_LYRIC_LINES}
                theme={visualizerTheme}
                subtitleTheme={visualizerSubtitleTheme}
                isDaylight={isDaylight}
                audioPower={audioPower}
                audioBands={audioBands}
                songTitle={track?.title ?? null}
                songArtist={track?.artist ?? null}
                songAlbum={track?.album ?? null}
                coverUrl={coverUrl}
                showText={Boolean(track)}
                seed={track?.key || `lyricx-vis-${visualizerMode}`}
                staticMode={staticMode}
                paused={!track?.playing}
                visualizerOpacity={visualizerOpacity}
                background={backgroundConfig}
                lyricsFontScale={typography.lyricsFontScale}
                subtitleFontScale={typography.subtitleFontScale}
                subtitleOverlayOpacity={typography.subtitleOverlayOpacity}
                subtitleOverlayBackground={typography.subtitleOverlayBackground}
                subtitleUpcomingLyricsBlur={typography.subtitleUpcomingLyricsBlur}
                showHarmonySubtitle={typography.showHarmonySubtitle}
                harmonySubtitleBackground={typography.harmonySubtitleBackground}
                showSubtitleTranslation={typography.showSubtitleTranslation}
                subtitleContentMode={typography.subtitleContentMode}
                subtitleOverlayLayout={typography.subtitleOverlayLayout}
                isPlayerChromeHidden={!showBar}
                {...styleAssets}
            />

            {!track && (
                <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center p-6">
                    <div className={`pointer-events-auto max-w-md w-full rounded-3xl border px-7 py-6 backdrop-blur-2xl text-center space-y-3 ${pillSurface}`}>
                        <div className="mx-auto w-12 h-12 rounded-2xl bg-violet-500/20 border border-violet-400/30 flex items-center justify-center">
                            <Music2 className="w-6 h-6 text-violet-300" />
                        </div>
                        <p className="text-[11px] uppercase tracking-[0.2em] opacity-65 font-semibold">
                            {t('visualizerEdition.badge')}
                        </p>
                        <h1 className="text-xl font-semibold tracking-tight">
                            {t('visualizerEdition.waitingTitle')}
                        </h1>
                        <p className="text-sm opacity-75 leading-relaxed">
                            {t('visualizerEdition.waitingBody')}
                        </p>
                        <div className="pt-2 flex items-center justify-center gap-2">
                            <button
                                type="button"
                                onClick={() => setDrawerOpen(true)}
                                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium transition-colors"
                            >
                                <Palette className="w-3.5 h-3.5" />
                                <span>{t('visualizerEdition.chooseStyle')}</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <VisualizerStyleDrawer
                open={drawerOpen}
                onClose={() => setDrawerOpen(false)}
                theme={visualizerTheme}
                isDaylight={isDaylight}
                visualizerMode={visualizerMode}
                visualizerTunings={visualizerTunings}
                backgroundConfig={backgroundConfig}
                onRefreshLyrics={refreshLyrics}
                hasTrack={Boolean(track)}
            />

            <div
                className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-2rem)] transition-all duration-300 ${
                    showBar ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3 pointer-events-none'
                }`}
            >
                <div className={`flex items-center gap-2.5 px-3 py-2 rounded-2xl border backdrop-blur-2xl ${pillSurface}`}>
                    <div className="flex items-center gap-2.5 min-w-0 pr-1">
                        {coverUrl ? (
                            <img
                                src={coverUrl}
                                alt={track?.title ?? 'Album cover'}
                                className="w-9 h-9 rounded-lg object-cover shrink-0 border border-white/10"
                            />
                        ) : (
                            <div className="w-9 h-9 rounded-lg bg-violet-500/20 border border-violet-400/25 flex items-center justify-center shrink-0">
                                <Music2 className="w-4 h-4 text-violet-300" />
                            </div>
                        )}
                        <div className="min-w-0 max-w-[210px]">
                            <p className="text-xs font-semibold truncate">
                                {track ? track.title : t('visualizerEdition.waitingShort')}
                            </p>
                            <p className="text-[11px] opacity-70 truncate">
                                {track ? `${track.artist} · ${statusText}` : statusText}
                            </p>
                        </div>
                    </div>

                    <div className="h-6 w-px bg-current/15 shrink-0" />

                    <div className="flex items-center gap-1 shrink-0">
                        <button
                            type="button"
                            onClick={() => cycleStyle(-1)}
                            className={`p-1.5 rounded-lg transition-colors ${buttonHover}`}
                            title={t('visualizerEdition.prevStyle')}
                            aria-label={t('visualizerEdition.prevStyle')}
                        >
                            <ChevronLeft className="w-4 h-4" />
                        </button>
                        <button
                            type="button"
                            onClick={() => setDrawerOpen(prev => !prev)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                                drawerOpen ? 'bg-violet-600 text-white' : buttonHover
                            }`}
                            title={t('visualizerEdition.chooseStyle')}
                        >
                            <VisualizerModeGlyph mode={visualizerMode} size={14} />
                            <span className="max-w-[110px] truncate">{getVisualizerModeLabel(visualizerMode, t)}</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => cycleStyle(1)}
                            className={`p-1.5 rounded-lg transition-colors ${buttonHover}`}
                            title={t('visualizerEdition.nextStyle')}
                            aria-label={t('visualizerEdition.nextStyle')}
                        >
                            <ChevronRight className="w-4 h-4" />
                        </button>
                    </div>

                    {track && (lyricLookupState === 'not-found' || lyricLookupState === 'error') && (
                        <button
                            type="button"
                            onClick={refreshLyrics}
                            className={`p-1.5 rounded-lg transition-colors ${buttonHover}`}
                            title={t('visualizerEdition.refreshLyrics')}
                            aria-label={t('visualizerEdition.refreshLyrics')}
                        >
                            <RefreshCw className="w-4 h-4" />
                        </button>
                    )}

                    {bridge?.setAlwaysOnTop && (
                        <button
                            type="button"
                            onClick={toggleAlwaysOnTop}
                            className={`p-1.5 rounded-lg transition-colors ${alwaysOnTop ? 'text-violet-400' : ''} ${buttonHover}`}
                            title={t('visualizerEdition.alwaysOnTop')}
                            aria-label={t('visualizerEdition.alwaysOnTop')}
                        >
                            {alwaysOnTop ? <Pin className="w-4 h-4" /> : <PinOff className="w-4 h-4" />}
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={toggleFullscreen}
                        className={`p-1.5 rounded-lg transition-colors ${buttonHover}`}
                        title={t('visualizerEdition.fullscreen')}
                        aria-label={t('visualizerEdition.fullscreen')}
                    >
                        {fullScreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default VisualizerEditionApp;
