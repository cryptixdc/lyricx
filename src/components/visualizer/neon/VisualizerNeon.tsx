import React, { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useReducedMotionFor } from '../../../hooks/useReducedMotionFor';
import { getLineRenderEndTime } from '../../../utils/lyrics/renderHints';
import { resolveLyricPixelRatio } from '../../../utils/lyricRenderQuality';
import type { VisualizerSharedProps } from '../definition';
import { useLyricRenderQuality } from '../renderQuality/useLyricRenderQuality';
import { useVisualizerRuntime } from '../runtime';
import { useFirstFrameDrawn } from '../styleTransition/firstFrame';
import { resolveSubtitleFontSizes } from '../subtitleFontSizes';
import VisualizerShell from '../VisualizerShell';
import VisualizerSubtitleOverlay from '../VisualizerSubtitleOverlay';
import { resolveNeonColors } from './neonPalette';
import { drawNeonFrame, prepareNeonLine } from './neonRenderer';
import type { NeonTuning } from './types';

// src/components/visualizer/neon/VisualizerNeon.tsx
// React shell and requestAnimationFrame loop for the additive 2D Neon gas-tube visualizer.

interface VisualizerNeonProps extends VisualizerSharedProps {
    neonTuning: NeonTuning;
}

const VisualizerNeon: React.FC<VisualizerNeonProps> = (props) => {
    const {
        neonTuning,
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
    const renderQuality = useLyricRenderQuality(neonTuning.render);
    const renderScale = isPreviewMode ? 1 : renderQuality.scale;
    const firstFrameDrawn = useFirstFrameDrawn();
    const canvasRef = useRef<HTMLCanvasElement>(null);

    const { activeLine, recentCompletedLine, nextLines } = useVisualizerRuntime({
        currentTime,
        currentLineIndex,
        lines,
        getLineEndTime: getLineRenderEndTime,
    });

    const preparedActive = useMemo(
        () => prepareNeonLine(activeLine ?? recentCompletedLine),
        [activeLine, recentCompletedLine],
    );
    const preparedNext = useMemo(() => prepareNeonLine(nextLines[0]), [nextLines]);
    const colors = useMemo(() => resolveNeonColors(neonTuning.palette, theme, isDaylight), [neonTuning.palette, theme, isDaylight]);

    const snapshot = useMemo(() => ({
        theme,
        colors,
        tuning: neonTuning,
        audioBands,
        lyricsFontScale,
        showText,
        staticMode,
        reducedMotion,
        seeThrough,
        isPreviewMode,
        songTitle: songTitle ?? '',
        songArtist: songArtist ?? '',
        waitingLabel: t('ui.waitingForMusic'),
        activeLine: preparedActive,
        nextLine: preparedNext,
        paused,
        renderScale,
    }), [
        audioBands,
        colors,
        isPreviewMode,
        lyricsFontScale,
        neonTuning,
        paused,
        preparedActive,
        preparedNext,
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

    const snapshotRef = useRef(snapshot);
    snapshotRef.current = snapshot;
    const renderFrameRef = useRef<(() => void) | null>(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
            firstFrameDrawn();
            return;
        }

        let rafId: number | null = null;
        let signaled = false;

        const syncSize = () => {
            const rect = canvas.getBoundingClientRect();
            const cssW = Math.max(160, rect.width || canvas.parentElement?.clientWidth || 640);
            const cssH = Math.max(120, rect.height || canvas.parentElement?.clientHeight || 360);
            const maxCapDpr = window.innerWidth <= 900 ? 1.5 : 2;
            const baseDpr = Math.min(maxCapDpr, window.devicePixelRatio || 1);
            const dpr = snapshotRef.current.isPreviewMode ? baseDpr : resolveLyricPixelRatio(baseDpr, snapshotRef.current.renderScale);
            const pw = Math.round(cssW * dpr);
            const ph = Math.round(cssH * dpr);
            if (canvas.width !== pw || canvas.height !== ph) {
                canvas.width = pw;
                canvas.height = ph;
            }
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            return { cssW, cssH };
        };

        const renderFrame = () => {
            const snap = snapshotRef.current;
            const { cssW, cssH } = syncSize();
            drawNeonFrame({
                ctx,
                width: cssW,
                height: cssH,
                timeSec: currentTime.get(),
                audioPower: audioPower.get(),
                audioLevels: {
                    bass: snap.audioBands.bass.get(),
                    mid: snap.audioBands.mid.get(),
                    treble: snap.audioBands.treble.get(),
                },
                theme: snap.theme,
                colors: snap.colors,
                tuning: snap.tuning,
                activeLine: snap.activeLine,
                nextLine: snap.nextLine,
                lyricsFontScale: snap.lyricsFontScale,
                showText: snap.showText,
                isPreviewMode: snap.isPreviewMode,
                seeThrough: snap.seeThrough,
                songTitle: snap.songTitle,
                songArtist: snap.songArtist,
                staticMode: snap.staticMode,
                reducedMotion: snap.reducedMotion,
                waitingLabel: snap.waitingLabel,
            });
            if (!signaled) {
                signaled = true;
                firstFrameDrawn();
            }
        };
        renderFrameRef.current = renderFrame;

        const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => renderFrame()) : null;
        observer?.observe(canvas);

        const shouldAnimate = !paused && !staticMode && !reducedMotion;
        const loop = () => {
            renderFrame();
            const cur = snapshotRef.current;
            if (!cur.paused && !cur.staticMode && !cur.reducedMotion) {
                rafId = requestAnimationFrame(loop);
            } else {
                rafId = null;
            }
        };

        if (shouldAnimate) {
            rafId = requestAnimationFrame(loop);
        } else {
            renderFrame();
        }

        return () => {
            renderFrameRef.current = null;
            if (rafId !== null) cancelAnimationFrame(rafId);
            observer?.disconnect();
        };
    }, [audioPower, currentTime, firstFrameDrawn, paused, reducedMotion, staticMode]);

    // Ensure snapshot / tuning / active-line changes repaint immediately even when RAF is paused or static.
    useEffect(() => {
        renderFrameRef.current?.();
    }, [snapshot]);

    // Paused seek or static scrub requests one redraw without a continuous RAF loop.
    useEffect(() => currentTime.on('change', () => {
        if (paused || staticMode || reducedMotion) {
            renderFrameRef.current?.();
        }
    }), [currentTime, paused, reducedMotion, staticMode]);

    const fontSizes = resolveSubtitleFontSizes(lyricsFontScale);

    return (
        <VisualizerShell
            theme={theme}
            audioPower={audioPower}
            audioBands={audioBands}
            sharedProps={props}
            renderBackground={false}
        >
            <canvas ref={canvasRef} className="w-full h-full block" />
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

export default VisualizerNeon;
