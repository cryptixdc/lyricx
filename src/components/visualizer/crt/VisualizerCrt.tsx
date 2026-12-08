import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useReducedMotionFor } from '../../../hooks/useReducedMotionFor';
import { resolveThemeFontStack, resolveThemeFontWeight } from '../../../utils/fontStacks';
import { getLineRenderEndTime } from '../../../utils/lyrics/renderHints';
import type { VisualizerSharedProps } from '../definition';
import { useLyricRenderQuality } from '../renderQuality/useLyricRenderQuality';
import { useVisualizerRuntime } from '../runtime';
import { useFirstFrameDrawn } from '../styleTransition/firstFrame';
import { resolveSubtitleFontSizes } from '../subtitleFontSizes';
import VisualizerShell from '../VisualizerShell';
import VisualizerSubtitleOverlay from '../VisualizerSubtitleOverlay';
import { CrtRuntime, type CrtRuntimeSnapshot } from './createCrtRuntime';
import { prepareCrtLine } from './crtFrameRenderer';
import type { CrtTuning } from './types';

// src/components/visualizer/crt/VisualizerCrt.tsx
// React shell for the Retro CRT visualizer, connecting discrete lyric state and WebGL2 runtime.

interface VisualizerCrtProps extends VisualizerSharedProps {
    crtTuning: CrtTuning;
}

const VisualizerCrt: React.FC<VisualizerCrtProps> = (props) => {
    const {
        crtTuning,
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
        isPreviewMode = false,
        songTitle,
        songArtist,
    } = props;

    const seeThrough = !isPreviewMode && (props.background?.transparent ?? false);
    const { t } = useTranslation();
    const reducedMotion = useReducedMotionFor('uiMicroMotion');
    const renderQuality = useLyricRenderQuality(crtTuning.render);
    const renderScale = isPreviewMode ? 1 : renderQuality.scale;
    const firstFrameDrawn = useFirstFrameDrawn();
    const hostRef = useRef<HTMLDivElement>(null);
    const runtimeRef = useRef<CrtRuntime | null>(null);
    const [contextEpoch, setContextEpoch] = useState(0);
    const [runtimeFailed, setRuntimeFailed] = useState(false);

    const { activeLine, recentCompletedLine, upcomingLine, nextLines } = useVisualizerRuntime({
        currentTime,
        currentLineIndex,
        lines,
        getLineEndTime: getLineRenderEndTime,
    });

    const preparedActive = useMemo(() => prepareCrtLine(activeLine), [activeLine]);
    const preparedRecent = useMemo(() => prepareCrtLine(recentCompletedLine), [recentCompletedLine]);

    const snapshot = useMemo<CrtRuntimeSnapshot>(() => ({
        theme,
        isDaylight,
        tuning: crtTuning,
        audioBands,
        lyricsFontScale,
        showText,
        paused,
        staticMode,
        reducedMotion,
        seeThrough,
        isPreviewMode,
        renderScale,
        songTitle: songTitle ?? '',
        songArtist: songArtist ?? '',
        waitingLabel: t('ui.waitingForMusic'),
        activeLine: preparedActive,
        recentCompletedLine: preparedRecent,
        upcomingLine: null,
    }), [
        audioBands,
        crtTuning,
        isDaylight,
        isPreviewMode,
        lyricsFontScale,
        paused,
        preparedActive,
        preparedRecent,
        reducedMotion,
        renderScale,
        seeThrough,
        showText,
        songArtist,
        songTitle,
        staticMode,
        t,
        theme,
    ]);

    const latestSnapshotRef = useRef(snapshot);
    latestSnapshotRef.current = snapshot;
    const firstFrameRef = useRef(firstFrameDrawn);
    firstFrameRef.current = firstFrameDrawn;

    useEffect(() => {
        const host = hostRef.current;
        if (!host) return undefined;
        try {
            const runtime = new CrtRuntime({
                host,
                currentTime,
                audioPower,
                snapshot: latestSnapshotRef.current,
                onContextLost: () => setRuntimeFailed(true),
                onContextRestored: () => {
                    setRuntimeFailed(false);
                    setContextEpoch(epoch => epoch + 1);
                },
                onFirstFrame: () => firstFrameRef.current(),
            });
            runtimeRef.current = runtime;
            setRuntimeFailed(prev => (prev ? false : prev));
            return () => {
                runtimeRef.current = null;
                runtime.destroy();
            };
        } catch (error) {
            console.error('[Crt] runtime init failed', error);
            setRuntimeFailed(true);
            firstFrameRef.current();
            return undefined;
        }
    }, [audioPower, contextEpoch, currentTime]);

    useEffect(() => {
        runtimeRef.current?.updateSnapshot(snapshot);
    }, [snapshot]);

    // Paused seek or static scrub requests one redraw without a continuous RAF loop.
    useEffect(() => currentTime.on('change', () => {
        if (paused || staticMode || reducedMotion) {
            runtimeRef.current?.requestFrame();
        }
    }), [currentTime, paused, reducedMotion, staticMode]);

    const subtitleFontSizes = resolveSubtitleFontSizes(lyricsFontScale);
    const fallbackText = currentLineIndex >= 0 && currentLineIndex < lines.length ? lines[currentLineIndex].fullText : '';

    return (
        <VisualizerShell
            theme={theme}
            audioPower={audioPower}
            audioBands={audioBands}
            sharedProps={props}
            renderBackground={false}
        >
            <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
                <div ref={hostRef} className={runtimeFailed ? 'pointer-events-none opacity-0 absolute inset-0' : 'absolute inset-0'} aria-hidden="true" />
                {runtimeFailed && (
                    <div
                        className="absolute inset-0 flex items-center justify-center px-10 text-center"
                        style={{
                            color: theme.primaryColor,
                            fontFamily: resolveThemeFontStack(theme),
                            fontWeight: resolveThemeFontWeight(theme, 700),
                            fontSize: `clamp(1.8rem, ${4.8 * lyricsFontScale}vw, 5rem)`,
                        }}
                    >
                        {showText ? (fallbackText || t('ui.waitingForMusic')) : null}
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
                translationFontSize={subtitleFontSizes.translationFontSize}
                upcomingFontSize={subtitleFontSizes.upcomingFontSize}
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

export default VisualizerCrt;
