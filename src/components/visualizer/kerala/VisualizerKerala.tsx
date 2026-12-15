import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useReducedMotionFor } from '../../../hooks/useReducedMotionFor';
import { resolveThemeFontStack, resolveThemeFontWeight } from '../../../utils/fontStacks';
import { resolveLyricAntialias } from '../../../utils/lyricRenderQuality';
import { getLineRenderEndTime } from '../../../utils/lyrics/renderHints';
import type { VisualizerSharedProps } from '../definition';
import { useVisualizerPixiHost } from '../pixi/pixiRuntimeHost';
import { useLyricRenderQuality } from '../renderQuality/useLyricRenderQuality';
import { useVisualizerRuntime } from '../runtime';
import { useVisualizerSongCommit } from '../songHandover';
import { resolveSubtitleFontSizes } from '../subtitleFontSizes';
import VisualizerShell from '../VisualizerShell';
import VisualizerSubtitleOverlay from '../VisualizerSubtitleOverlay';
import type { KeralaLyricsFrame, KeralaSongContext, KeralaThreeRuntime } from './createKeralaThreeRuntime';
import { prepareKeralaLine } from './keralaSceneModel';
import type { KeralaTuning } from './types';

// src/components/visualizer/kerala/VisualizerKerala.tsx
// React shell binding Kerala Munnar Three.js 3D WebGL runtime, song handover, seek listener, and subtitle overlay.

interface VisualizerKeralaProps extends VisualizerSharedProps {
    keralaTuning: KeralaTuning;
}

const VisualizerKerala: React.FC<VisualizerKeralaProps> = (props) => {
    const {
        keralaTuning,
        currentTime,
        currentLineIndex,
        lines,
        theme,
        subtitleTheme,
        isDaylight = false,
        audioPower,
        audioBands,
        showText = true,
        lyricsFontScale = 1,
        subtitleFontScale,
        subtitleOverlayOpacity,
        subtitleOverlayBackground,
        subtitleUpcomingLyricsBlur,
        isPlayerChromeHidden = false,
        hideTranslationSubtitle = false,
        subtitleOverlayLayout,
        staticMode = false,
        paused = false,
        seed = 'kerala',
        isPreviewMode = false,
        songTitle,
        songArtist,
    } = props;

    const seeThrough = !isPreviewMode && (props.background?.transparent ?? false);
    const { t } = useTranslation();
    const reducedMotion = useReducedMotionFor('uiMicroMotion');
    const hostRef = useRef<HTMLDivElement>(null);
    const [runtimeFailed, setRuntimeFailed] = useState(false);
    const [contextEpoch, setContextEpoch] = useState(0);

    const renderQuality = useLyricRenderQuality(keralaTuning.render);
    const renderScale = isPreviewMode ? 1 : renderQuality.scale;
    const antialias = isPreviewMode ? false : resolveLyricAntialias(renderQuality.antialias, false);

    const committedSong = useVisualizerSongCommit({
        seed,
        lines,
        currentTime,
        readyGraceMs: 2500,
    });
    const committedSeed = committedSong.seed ? String(committedSong.seed) : 'kerala';

    const { activeLine, recentCompletedLine, nextLines } = useVisualizerRuntime({
        currentTime,
        currentLineIndex,
        lines,
        getLineEndTime: getLineRenderEndTime,
    });

    const lineForStage = currentLineIndex >= 0 && currentLineIndex < lines.length ? activeLine : recentCompletedLine;
    const preparedActive = useMemo(
        () => prepareKeralaLine(lineForStage),
        [lineForStage],
    );
    const preparedNext = useMemo(() => prepareKeralaLine(nextLines[0]), [nextLines]);

    const lyricsFrame = useMemo<KeralaLyricsFrame>(() => ({
        activeLine: preparedActive,
        nextLine: preparedNext,
        lyricsFontScale,
        waitingLabel: t('ui.waitingForMusic'),
        songTitle: songTitle ?? '',
        songArtist: songArtist ?? '',
    }), [lyricsFontScale, preparedActive, preparedNext, songArtist, songTitle, t]);

    const flags = useMemo(() => ({
        isDaylight,
        showText,
        seeThrough,
        staticMode,
        reducedMotion,
        paused,
    }), [isDaylight, paused, reducedMotion, seeThrough, showText, staticMode]);

    const latestRef = useRef({ tuning: keralaTuning, lyricsFrame, flags, renderScale, audioPower, audioBands });
    latestRef.current = { tuning: keralaTuning, lyricsFrame, flags, renderScale, audioPower, audioBands };

    const songContext = useMemo<KeralaSongContext>(() => {
        const committedLines = committedSong.isInstrumental ? [] : committedSong.lines;
        return { seed: committedSeed, lines: committedLines, theme };
    }, [committedSeed, committedSong.isInstrumental, committedSong.lines, theme]);

    const runtimeRef = useVisualizerPixiHost<KeralaThreeRuntime, KeralaSongContext>({
        hostRef,
        label: 'Kerala',
        rebuildKey: [currentTime, antialias, contextEpoch],
        song: songContext,
        create: async (host, song, signal) => {
            const { KeralaThreeRuntime } = await import('./createKeralaThreeRuntime');
            const latest = latestRef.current;
            const runtime = await KeralaThreeRuntime.create({
                host,
                song,
                tuning: latest.tuning,
                currentTime,
                audioPower: latest.audioPower,
                audioBands: latest.audioBands,
                lyrics: latest.lyricsFrame,
                ...latest.flags,
                isPreviewMode,
                renderScale: latest.renderScale,
                antialias,
                signal,
                onContextLost: () => setRuntimeFailed(true),
                onContextRestored: () => {
                    setRuntimeFailed(false);
                    setContextEpoch(epoch => epoch + 1);
                },
            });
            runtime.setAudioSources(latestRef.current.audioPower, latestRef.current.audioBands);
            runtime.setLyrics(latestRef.current.lyricsFrame);
            runtime.setTuning(latestRef.current.tuning);
            runtime.setRenderScale(latestRef.current.renderScale);
            runtime.setFlags(latestRef.current.flags);
            return runtime;
        },
        swap: async (runtime, song) => {
            await runtime.swapSong(song);
        },
        destroy: runtime => runtime.destroy(),
        onFailedChange: setRuntimeFailed,
    });

    useEffect(() => {
        runtimeRef.current?.setTuning(keralaTuning);
    }, [keralaTuning, runtimeRef]);

    useEffect(() => {
        runtimeRef.current?.setLyrics(lyricsFrame);
    }, [lyricsFrame, runtimeRef]);

    useEffect(() => {
        runtimeRef.current?.setRenderScale(renderScale);
    }, [renderScale, runtimeRef]);

    useEffect(() => {
        runtimeRef.current?.setAudioSources(audioPower, audioBands);
    }, [audioBands, audioPower, runtimeRef]);

    useEffect(() => {
        runtimeRef.current?.setFlags(flags);
    }, [flags, runtimeRef]);

    // Redraw cleanly on manual scrub/seek or playback while paused/static
    useEffect(() => currentTime.on('change', () => {
        if (paused || staticMode || reducedMotion) {
            runtimeRef.current?.renderOnce();
        }
    }), [currentTime, paused, reducedMotion, runtimeRef, staticMode]);

    const fontSizes = resolveSubtitleFontSizes(lyricsFontScale);
    const currentLine = currentLineIndex >= 0 && currentLineIndex < lines.length ? lines[currentLineIndex] : undefined;
    const fallbackText = currentLine ? currentLine.fullText : '';

    return (
        <VisualizerShell
            theme={theme}
            audioPower={audioPower}
            audioBands={audioBands}
            sharedProps={props}
        >
            <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
                <div
                    ref={hostRef}
                    className={runtimeFailed ? 'pointer-events-none opacity-0 absolute inset-0' : 'absolute inset-0'}
                    aria-hidden="true"
                />
                {runtimeFailed && showText && !committedSong.isInstrumental && (
                    <div
                        className="flex h-full w-full items-center justify-center px-10 text-center"
                        style={{
                            color: theme.primaryColor,
                            fontFamily: resolveThemeFontStack(theme),
                            fontWeight: resolveThemeFontWeight(theme, 700),
                            fontSize: `clamp(2rem, ${5.4 * lyricsFontScale}vw, 5.6rem)`,
                        }}
                    >
                        {fallbackText || t('ui.waitingForMusic')}
                    </div>
                )}
            </div>
            <VisualizerSubtitleOverlay
                showText={showText}
                activeLine={activeLine}
                recentCompletedLine={recentCompletedLine}
                nextLines={nextLines}
                theme={theme}
                subtitleTheme={subtitleTheme}
                translationFontSize={fontSizes.translationFontSize}
                upcomingFontSize={fontSizes.upcomingFontSize}
                subtitleFontScale={subtitleFontScale}
                subtitleOverlayOpacity={subtitleOverlayOpacity}
                subtitleOverlayBackground={subtitleOverlayBackground}
                subtitleUpcomingLyricsBlur={subtitleUpcomingLyricsBlur}
                isPlayerChromeHidden={isPlayerChromeHidden}
                hideTranslationSubtitle={hideTranslationSubtitle}
                subtitleOverlayLayout={subtitleOverlayLayout}
            />
        </VisualizerShell>
    );
};

export default VisualizerKerala;
