import type { MotionValue } from 'framer-motion';
import type { AudioBands, LyricRenderScale, Theme } from '../../../types';
import { resolveLyricPixelRatio } from '../../../utils/lyricRenderQuality';
import { drawFisheyeContentFrame, type FisheyePreparedLine } from './fisheyeFrameRenderer';
import { FisheyeGlPresenter } from './fisheyeGlShaders';
import { resolveFisheyeColors, type FisheyeResolvedColors } from './fisheyePalette';
import type { FisheyeTuning } from './types';

// src/components/visualizer/fisheye/createFisheyeRuntime.ts
// Imperative RAF, offscreen 2D buffer, and WebGL2 spherical Fisheye TV presenter.

export interface FisheyeRuntimeSnapshot {
    theme: Theme;
    isDaylight: boolean;
    tuning: FisheyeTuning;
    audioBands: AudioBands;
    lyricsFontScale: number;
    showText: boolean;
    paused: boolean;
    staticMode: boolean;
    reducedMotion: boolean;
    seeThrough: boolean;
    isPreviewMode: boolean;
    renderScale: LyricRenderScale;
    songTitle: string;
    songArtist: string;
    waitingLabel: string;
    activeLine: FisheyePreparedLine | null;
    recentCompletedLine: FisheyePreparedLine | null;
}

export class FisheyeRuntime {
    private readonly host: HTMLDivElement;
    private outputCanvas: HTMLCanvasElement;
    private readonly bufferCanvas: HTMLCanvasElement;
    private readonly bufferCtx: CanvasRenderingContext2D;
    private readonly glPresenter: FisheyeGlPresenter | null;
    private readonly fallbackCtx: CanvasRenderingContext2D | null;
    private readonly currentTime: MotionValue<number>;
    private readonly audioPower: MotionValue<number>;
    private readonly onFirstFrame: () => void;
    private readonly observer: ResizeObserver;

    private snapshot: FisheyeRuntimeSnapshot;
    private colors: FisheyeResolvedColors;
    private cssWidth = 0;
    private cssHeight = 0;
    private pixelWidth = 0;
    private pixelHeight = 0;
    private rafId: number | null = null;
    private mountedAtMs = performance.now();
    private contextLost = false;
    private firstFrameNotified = false;
    private destroyed = false;

    constructor(options: {
        host: HTMLDivElement;
        currentTime: MotionValue<number>;
        audioPower: MotionValue<number>;
        snapshot: FisheyeRuntimeSnapshot;
        onContextLost: () => void;
        onContextRestored: () => void;
        onFirstFrame: () => void;
    }) {
        this.host = options.host;
        this.currentTime = options.currentTime;
        this.audioPower = options.audioPower;
        this.snapshot = options.snapshot;
        this.onFirstFrame = options.onFirstFrame;
        this.colors = resolveFisheyeColors(options.snapshot.tuning.palette, options.snapshot.theme, options.snapshot.isDaylight);

        const configure = (c: HTMLCanvasElement) => {
            c.style.width = '100%';
            c.style.height = '100%';
            c.style.display = 'block';
        };

        this.outputCanvas = document.createElement('canvas');
        configure(this.outputCanvas);

        this.bufferCanvas = document.createElement('canvas');
        const ctx = this.bufferCanvas.getContext('2d');
        if (!ctx) throw new Error('[FisheyeRuntime] Failed to allocate 2D offscreen canvas');
        this.bufferCtx = ctx;

        this.glPresenter = FisheyeGlPresenter.create(
            this.outputCanvas,
            () => {
                this.contextLost = true;
                if (this.rafId !== null) {
                    cancelAnimationFrame(this.rafId);
                    this.rafId = null;
                }
                options.onContextLost();
            },
            () => {
                this.contextLost = false;
                options.onContextRestored();
            },
        );
        if (!this.glPresenter) {
            this.outputCanvas = document.createElement('canvas');
            configure(this.outputCanvas);
            this.fallbackCtx = this.outputCanvas.getContext('2d');
            if (!this.fallbackCtx) {
                throw new Error('[FisheyeRuntime] Failed to allocate WebGL2 or Canvas 2D output context');
            }
        } else {
            this.fallbackCtx = null;
        }
        this.host.appendChild(this.outputCanvas);

        this.observer = new ResizeObserver((entries) => {
            const entry = entries[0];
            if (!entry) return;
            this.updateDimensions(entry.contentRect.width, entry.contentRect.height);
        });
        this.observer.observe(this.host);

        const rect = this.host.getBoundingClientRect();
        this.updateDimensions(rect.width || 640, rect.height || 360);
        this.scheduleLoop();
    }

    private updateDimensions(width: number, height: number): void {
        const w = Math.max(64, Math.round(width));
        const h = Math.max(48, Math.round(height));
        const maxCapDpr = typeof window !== 'undefined' && window.innerWidth <= 900 ? 1.5 : 2;
        const baseDpr = Math.min(maxCapDpr, window.devicePixelRatio || 1);
        const ratio = this.snapshot.isPreviewMode ? baseDpr : resolveLyricPixelRatio(baseDpr, this.snapshot.renderScale);
        const pw = Math.max(64, Math.round(w * ratio));
        const ph = Math.max(48, Math.round(h * ratio));

        if (w !== this.cssWidth || h !== this.cssHeight || pw !== this.pixelWidth || ph !== this.pixelHeight) {
            this.cssWidth = w;
            this.cssHeight = h;
            this.pixelWidth = pw;
            this.pixelHeight = ph;
            this.outputCanvas.width = pw;
            this.outputCanvas.height = ph;
            this.bufferCanvas.width = pw;
            this.bufferCanvas.height = ph;
            this.bufferCtx.setTransform(pw / w, 0, 0, ph / h, 0, 0);
            this.requestFrame();
        }
    }

    updateSnapshot(next: FisheyeRuntimeSnapshot): void {
        const scaleChanged = next.renderScale !== this.snapshot.renderScale || next.isPreviewMode !== this.snapshot.isPreviewMode;
        this.snapshot = next;
        this.colors = resolveFisheyeColors(next.tuning.palette, next.theme, next.isDaylight);
        if (scaleChanged) {
            this.updateDimensions(this.cssWidth, this.cssHeight);
        }
        this.scheduleLoop();
        if (next.paused || next.staticMode || next.reducedMotion) {
            this.renderFrame(performance.now());
        }
    }

    requestFrame(): void {
        if (this.destroyed || this.contextLost) return;
        if (this.rafId === null) {
            this.rafId = requestAnimationFrame((now) => {
                this.rafId = null;
                this.renderFrame(now);
                if (this.shouldRunContinuousLoop()) {
                    this.scheduleLoop();
                }
            });
        }
    }

    private shouldRunContinuousLoop(): boolean {
        return !this.destroyed && !this.contextLost && !this.snapshot.paused && !this.snapshot.staticMode && !this.snapshot.reducedMotion;
    }

    private scheduleLoop(): void {
        if (this.shouldRunContinuousLoop() && this.rafId === null) {
            this.rafId = requestAnimationFrame((now) => {
                this.rafId = null;
                this.renderFrame(now);
                this.scheduleLoop();
            });
        }
    }

    private renderFrame(nowMs: number): void {
        if (this.destroyed) return;
        const snap = this.snapshot;
        const timeSec = this.currentTime.get();
        const power = this.audioPower.get();

        drawFisheyeContentFrame({
            ctx: this.bufferCtx,
            width: this.cssWidth,
            height: this.cssHeight,
            timeSec,
            audioPower: power,
            audioBands: snap.audioBands,
            theme: snap.theme,
            colors: this.colors,
            tuning: snap.tuning,
            activeLine: snap.activeLine,
            recentCompletedLine: snap.recentCompletedLine,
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

        const rawBass = snap.audioBands.bass?.get() ?? power;
        const bassNorm = Math.max(0, Math.min(1, rawBass > 1 ? rawBass / 255 : rawBass));
        const shaderTime = (snap.paused ? timeSec : (nowMs - this.mountedAtMs) * 0.001) % 3600;

        if (this.glPresenter) {
            this.glPresenter.draw(this.bufferCanvas, this.pixelWidth, this.pixelHeight, {
                time: shaderTime,
                lens: snap.tuning.lensStrength,
                chromatic: snap.tuning.chromaticSplit,
                scanlines: snap.tuning.scanlineDepth,
                bounce: snap.staticMode || snap.reducedMotion || snap.paused ? 0 : bassNorm * snap.tuning.motionBounce,
                tvFrame: snap.tuning.tvFrame ? 1 : 0,
                staticMode: snap.staticMode || snap.reducedMotion ? 1 : 0,
                seeThrough: snap.seeThrough ? 1 : 0,
                bezelColor: this.colors.bezelRgb,
            });
        } else if (this.fallbackCtx) {
            this.fallbackCtx.clearRect(0, 0, this.pixelWidth, this.pixelHeight);
            this.fallbackCtx.drawImage(this.bufferCanvas, 0, 0, this.pixelWidth, this.pixelHeight);
        }

        if (!this.firstFrameNotified) {
            this.firstFrameNotified = true;
            this.onFirstFrame();
        }
    }

    destroy(): void {
        if (this.destroyed) return;
        this.destroyed = true;
        if (this.rafId !== null) {
            cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }
        this.observer.disconnect();
        this.glPresenter?.destroy();
        this.outputCanvas.remove();
    }
}
