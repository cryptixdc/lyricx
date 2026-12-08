import type { MotionValue } from 'framer-motion';
import type { AudioBands, LyricRenderScale, Theme } from '../../../types';
import { resolveLyricPixelRatio } from '../../../utils/lyricRenderQuality';
import { parseColorChannels } from '../colorMix';
import { drawCrtContentFrame, type CrtPreparedLine } from './crtFrameRenderer';
import { CrtGlPresenter } from './crtGlShaders';
import { resolveCrtColors, type CrtResolvedColors } from './crtPalette';
import type { CrtTuning } from './types';

// src/components/visualizer/crt/createCrtRuntime.ts
// Imperative RAF, offscreen 2D buffer, and WebGL2 CRT shader loop reading MotionValues without React re-renders.

export interface CrtRuntimeSnapshot {
    theme: Theme;
    isDaylight: boolean;
    tuning: CrtTuning;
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
    activeLine: CrtPreparedLine | null;
    recentCompletedLine: CrtPreparedLine | null;
    upcomingLine: CrtPreparedLine | null;
}

const parseHexTriplet = (hex: string): [number, number, number] => {
    const parsed = parseColorChannels(hex);
    return parsed ? [parsed.r / 255, parsed.g / 255, parsed.b / 255] : [0.02, 0.03, 0.05];
};

export class CrtRuntime {
    private readonly host: HTMLDivElement;
    private outputCanvas: HTMLCanvasElement;
    private readonly bufferCanvas: HTMLCanvasElement;
    private readonly bufferCtx: CanvasRenderingContext2D;
    private readonly glPresenter: CrtGlPresenter | null;
    private readonly fallbackCtx: CanvasRenderingContext2D | null;
    private readonly currentTime: MotionValue<number>;
    private readonly audioPower: MotionValue<number>;
    private readonly onFirstFrame: () => void;
    private readonly observer: ResizeObserver;

    private snapshot: CrtRuntimeSnapshot;
    private colors: CrtResolvedColors;
    private cssWidth = 0;
    private cssHeight = 0;
    private pixelWidth = 0;
    private pixelHeight = 0;
    private rafId: number | null = null;
    private mountedAtMs = performance.now();
    private lastFrameMs = performance.now();
    private prevBass = 0;
    private glitchEnvelope = 0;
    private contextLost = false;
    private firstFrameNotified = false;
    private destroyed = false;

    constructor(options: {
        host: HTMLDivElement;
        currentTime: MotionValue<number>;
        audioPower: MotionValue<number>;
        snapshot: CrtRuntimeSnapshot;
        onContextLost: () => void;
        onContextRestored: () => void;
        onFirstFrame: () => void;
    }) {
        this.host = options.host;
        this.currentTime = options.currentTime;
        this.audioPower = options.audioPower;
        this.snapshot = options.snapshot;
        this.onFirstFrame = options.onFirstFrame;
        this.colors = resolveCrtColors(options.snapshot.tuning.palette, options.snapshot.theme, options.snapshot.isDaylight);

        const configureCanvas = (canvas: HTMLCanvasElement) => {
            canvas.style.width = '100%';
            canvas.style.height = '100%';
            canvas.style.display = 'block';
        };

        this.outputCanvas = document.createElement('canvas');
        configureCanvas(this.outputCanvas);

        this.bufferCanvas = document.createElement('canvas');
        const ctx = this.bufferCanvas.getContext('2d');
        if (!ctx) throw new Error('[CrtRuntime] Failed to allocate 2D offscreen canvas');
        this.bufferCtx = ctx;

        this.glPresenter = CrtGlPresenter.create(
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
            // Replace canvas before requesting 2D since a failed WebGL2 probe can still taint the original element.
            this.outputCanvas = document.createElement('canvas');
            configureCanvas(this.outputCanvas);
            this.fallbackCtx = this.outputCanvas.getContext('2d');
            if (!this.fallbackCtx) {
                throw new Error('[CrtRuntime] Failed to allocate WebGL2 or Canvas 2D output context');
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
        const pixelRatio = this.snapshot.isPreviewMode
            ? baseDpr
            : resolveLyricPixelRatio(baseDpr, this.snapshot.renderScale);
        const pw = Math.max(64, Math.round(w * pixelRatio));
        const ph = Math.max(48, Math.round(h * pixelRatio));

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

    updateSnapshot(next: CrtRuntimeSnapshot): void {
        const scaleChanged = next.renderScale !== this.snapshot.renderScale || next.isPreviewMode !== this.snapshot.isPreviewMode;
        this.snapshot = next;
        this.colors = resolveCrtColors(next.tuning.palette, next.theme, next.isDaylight);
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
        const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
        this.lastFrameMs = nowMs;

        const snap = this.snapshot;
        const timeSec = this.currentTime.get();
        const power = this.audioPower.get();

        // Detect bass/treble transients for subtle CRT horizontal tear bursts
        const rawBass = snap.audioBands.bass?.get() ?? 0;
        const bassNorm = rawBass > 1 ? rawBass / 255 : rawBass;
        const rawTreble = snap.audioBands.treble?.get() ?? 0;
        const trebleNorm = rawTreble > 1 ? rawTreble / 255 : rawTreble;
        const bassDelta = Math.max(0, bassNorm - this.prevBass);
        this.prevBass = bassNorm;

        if (!snap.staticMode && !snap.reducedMotion && !snap.paused) {
            const spike = bassDelta > 0.14 || trebleNorm > 0.72 ? Math.min(1, bassDelta * 3.2 + trebleNorm * 0.35) : 0;
            this.glitchEnvelope = Math.max(spike, this.glitchEnvelope * Math.exp(-9 * dt));
        } else {
            this.glitchEnvelope = 0;
        }

        drawCrtContentFrame({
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
            upcomingLine: snap.upcomingLine,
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

        const warmupElapsed = (nowMs - this.mountedAtMs) / 380;
        const warmup = snap.staticMode || snap.reducedMotion || snap.isPreviewMode ? 1 : Math.min(1, warmupElapsed);

        const shaderTime = (snap.paused ? timeSec : (nowMs - this.mountedAtMs) * 0.001) % 3600;

        if (this.glPresenter) {
            this.glPresenter.draw(this.bufferCanvas, this.pixelWidth, this.pixelHeight, {
                time: shaderTime,
                curvature: snap.tuning.curvature,
                scanlines: snap.tuning.scanlineIntensity,
                aberration: snap.tuning.chromaticAberration * this.colors.triadTint,
                glitch: this.glitchEnvelope * snap.tuning.glitchReactivity,
                warmup,
                staticMode: snap.staticMode || snap.reducedMotion ? 1 : 0,
                seeThrough: snap.seeThrough ? 1 : 0,
                bezelColor: parseHexTriplet(this.colors.outerBg),
            });
        } else if (this.fallbackCtx) {
            this.fallbackCtx.clearRect(0, 0, this.pixelWidth, this.pixelHeight);
            this.fallbackCtx.drawImage(this.bufferCanvas, 0, 0);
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
        if (this.outputCanvas.parentNode === this.host) {
            this.host.removeChild(this.outputCanvas);
        }
    }
}
