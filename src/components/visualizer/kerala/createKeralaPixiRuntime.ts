import type { MotionValue } from 'framer-motion';
import type { Container, Graphics, Rectangle, Sprite, Texture } from 'pixi.js';
import type { AudioBands, Line, LyricRenderScale, Theme } from '../../../types';
import { resolveThemeFontStack, resolveThemeFontWeight } from '../../../utils/fontStacks';
import { resolveLyricPixelRatio } from '../../../utils/lyricRenderQuality';
import { splitLyricGraphemes } from '../../../utils/lyrics/graphemeTiming';
import { createBloomFilter, type BloomFilter } from '../pixi/bloomFilter';
import { loadPixi } from '../pixi/loadPixi';
import { destroyPixiContainerChildren, destroyPixiDisplayTree, type PixiDisplayNode } from '../pixi/pixiDisplayResources';
import { linkPixiPrograms } from '../pixi/pixiProgramLinks';
import { makePixiContext } from '../pixi/pixiWebGLContext';
import { resolveKeralaColors, type KeralaResolvedColors } from './keralaPalette';
import {
    compileKeralaMunnarShow,
    normalizeKeralaAudio,
    pickMoteColor,
    prepareKeralaLine,
    sampleMunnarMote,
    sampleMunnarRiseTrail,
    type KeralaMunnarProgram,
    type KeralaPreparedLine,
} from './keralaSceneModel';
import type { KeralaTuning } from './types';

// src/components/visualizer/kerala/createKeralaPixiRuntime.ts
// Pixi WebGL runtime for Kerala Munnar: twilight/dawn Western Ghats sky, layered terraced tea hills,
// shimmering mountain waterfall, drifting valley mist, Neelakurinji & firefly blooms, sharp lyrics & contour border.

type PixiModule = typeof import('pixi.js');

export interface KeralaSongContext {
    seed: string;
    lines: readonly Line[];
    theme: Theme;
}

export interface KeralaLyricsFrame {
    activeLine: KeralaPreparedLine | null;
    nextLine: KeralaPreparedLine | null;
    lyricsFontScale: number;
    waitingLabel: string;
    songTitle: string;
    songArtist: string;
}

export interface KeralaRuntimeOptions {
    host: HTMLDivElement;
    song: KeralaSongContext;
    tuning: KeralaTuning;
    currentTime: MotionValue<number>;
    audioPower: MotionValue<number>;
    audioBands: AudioBands;
    lyrics: KeralaLyricsFrame;
    isDaylight: boolean;
    staticMode: boolean;
    reducedMotion: boolean;
    showText: boolean;
    seeThrough: boolean;
    isPreviewMode: boolean;
    paused: boolean;
    renderScale: LyricRenderScale;
    antialias: boolean;
    signal?: AbortSignal;
}

interface KeralaTextures {
    glow: Texture;
    dot: Texture;
    petal: Texture;
    mist: Texture;
    star4: Texture;
    destroy: () => void;
}

interface SpritePool {
    layer: Container;
    sprites: Sprite[];
    used: number;
    shown: number;
}

const MIN_WIDTH = 1;
const MIN_HEIGHT = 1;
const MAX_PARTICLES = 560;
const STAR_COUNT = 38;
const clamp01 = (v: number): number => (v <= 0 ? 0 : v >= 1 ? 1 : v);

const resolveBaseResolution = (dpr: number): number => {
    const safeDpr = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
    const isNarrow = typeof window !== 'undefined' && window.innerWidth <= 900;
    return Math.min(isNarrow ? 1.5 : 2, safeDpr);
};

const createRadialCanvas = (size: number, innerAlpha: number, midStop: number, midAlpha: number): HTMLCanvasElement => {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const c = size * 0.5;
    const grad = ctx.createRadialGradient(c, c, 0, c, c, c);
    grad.addColorStop(0, `rgba(255,255,255,${innerAlpha})`);
    grad.addColorStop(midStop, `rgba(255,255,255,${midAlpha})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    return canvas;
};

const createMistCanvas = (w: number, h: number): HTMLCanvasElement => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);
    ctx.scale(1, h / w);
    const r = w * 0.48;
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    grad.addColorStop(0, 'rgba(255,255,255,0.68)');
    grad.addColorStop(0.55, 'rgba(255,255,255,0.22)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return canvas;
};

const createPetalCanvas = (size: number): HTMLCanvasElement => {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const c = size * 0.5;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(c, c, size * 0.36, size * 0.19, -0.3, 0, Math.PI * 2);
    ctx.fill();
    return canvas;
};

const createStar4Canvas = (size: number): HTMLCanvasElement => {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const c = size * 0.5;
    const rOuter = size * 0.46;
    const rInner = size * 0.1;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
        const rad = i % 2 === 0 ? rOuter : rInner;
        const ang = (i * Math.PI) / 4;
        const x = c + Math.cos(ang) * rad;
        const y = c + Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    return canvas;
};

const createTextures = (pixi: PixiModule, resolution: number): KeralaTextures => {
    const scale = Math.max(1, Math.min(2, resolution));
    const glow = pixi.Texture.from(createRadialCanvas(Math.round(64 * scale), 1, 0.35, 0.38));
    const dot = pixi.Texture.from(createRadialCanvas(Math.round(28 * scale), 1, 0.55, 0.72));
    const petal = pixi.Texture.from(createPetalCanvas(Math.round(32 * scale)));
    const mist = pixi.Texture.from(createMistCanvas(Math.round(160 * scale), Math.round(64 * scale)));
    const star4 = pixi.Texture.from(createStar4Canvas(Math.round(48 * scale)));
    return {
        glow,
        dot,
        petal,
        mist,
        star4,
        destroy: () => {
            glow.destroy(true);
            dot.destroy(true);
            petal.destroy(true);
            mist.destroy(true);
            star4.destroy(true);
        },
    };
};

const paintSkyCanvas = (colors: KeralaResolvedColors): HTMLCanvasElement => {
    const canvas = document.createElement('canvas');
    canvas.width = 4;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0, colors.skyTop);
    grad.addColorStop(0.54, colors.skyMid);
    grad.addColorStop(1, colors.skyHorizon);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    return canvas;
};

export class KeralaPixiRuntime {
    private destroyed = false;
    private resizeObserver: ResizeObserver | null = null;
    private width = 0;
    private height = 0;
    private renderResolution = 1;
    private show: KeralaMunnarProgram;
    private colors: KeralaResolvedColors;

    private skyLayer!: Container;
    private skySprite!: Sprite;
    private skyTex: Texture | null = null;
    private skyKey = '';

    private worldLayer!: Container;
    private landscapeGfx!: Graphics;
    private particleRoot!: Container;
    private normalPool!: SpritePool;
    private addPool!: SpritePool;

    private foregroundLayer!: Container;
    private textCanvas!: HTMLCanvasElement;
    private textCtx!: CanvasRenderingContext2D;
    private textSprite!: Sprite;
    private textTexture: Texture | null = null;
    private frameGfx!: Graphics;

    private textures: KeralaTextures;
    private bloomFilter: BloomFilter | null = null;
    private bloomArea: Rectangle | null = null;
    private starPositions: Array<{ sx: number; sy: number; phase: number; size: number }> = [];

    private lastTextKey = '';
    private lastFrameKey = '';
    private byteScaleAudio = false;

    private constructor(
        private readonly pixi: PixiModule,
        private readonly options: KeralaRuntimeOptions,
        private readonly app: import('pixi.js').Application,
        resolution: number,
    ) {
        this.renderResolution = resolution;
        this.show = compileKeralaMunnarShow(options.song.lines, options.song.seed);
        this.colors = resolveKeralaColors(options.tuning.palette, options.song.theme, options.isDaylight);
        this.textures = createTextures(pixi, resolution);
        for (let i = 0; i < STAR_COUNT; i++) {
            const a = ((i * 73 + 17) % 97) / 97;
            const b = ((i * 41 + 11) % 89) / 89;
            this.starPositions.push({
                sx: 0.04 + a * 0.92,
                sy: 0.04 + b * 0.44,
                phase: i * 0.9,
                size: 0.4 + (i % 3) * 0.25,
            });
        }
    }

    static async create(options: KeralaRuntimeOptions): Promise<KeralaPixiRuntime> {
        const pixi = await loadPixi();
        const contextOptions = {
            backgroundAlpha: 0,
            antialias: options.antialias,
            powerPreference: 'high-performance',
        } as const;
        const context = await makePixiContext(pixi, contextOptions, options.signal);
        const app = new pixi.Application();
        const width = Math.max(options.host.clientWidth, MIN_WIDTH);
        const height = Math.max(options.host.clientHeight, MIN_HEIGHT);
        const resolution = options.isPreviewMode
            ? resolveBaseResolution(window.devicePixelRatio)
            : resolveLyricPixelRatio(resolveBaseResolution(window.devicePixelRatio), options.renderScale);

        await app.init({
            width,
            height,
            ...contextOptions,
            ...context,
            autoDensity: true,
            resolution,
            autoStart: false,
            sharedTicker: false,
            preference: 'webgl',
        });

        if (app.renderer.type !== pixi.RendererType.WEBGL) {
            app.destroy({ removeView: true });
            throw new Error('Kerala Munnar requires WebGL');
        }

        const runtime = new KeralaPixiRuntime(pixi, options, app, resolution);
        try {
            runtime.initLayers();

            if (options.signal?.aborted) {
                runtime.destroy();
                throw new DOMException('Kerala runtime creation cancelled', 'AbortError');
            }
            await runtime.install();
            if (options.signal?.aborted) {
                runtime.destroy();
                throw new DOMException('Kerala runtime creation cancelled', 'AbortError');
            }
            return runtime;
        } catch (error) {
            runtime.destroy();
            throw error;
        }
    }

    private initLayers() {
        const { pixi } = this;
        this.skyLayer = new pixi.Container();
        this.skySprite = new pixi.Sprite();
        this.skyLayer.addChild(this.skySprite);

        this.worldLayer = new pixi.Container();
        this.landscapeGfx = new pixi.Graphics();
        this.particleRoot = new pixi.Container({ isRenderGroup: true });
        this.normalPool = this.makePool('normal');
        this.addPool = this.makePool('add');
        this.worldLayer.addChild(this.landscapeGfx, this.particleRoot);

        this.foregroundLayer = new pixi.Container();
        this.textCanvas = document.createElement('canvas');
        this.textCtx = this.textCanvas.getContext('2d')!;
        this.textSprite = new pixi.Sprite();
        this.frameGfx = new pixi.Graphics();
        this.foregroundLayer.addChild(this.textSprite, this.frameGfx);

        this.app.stage.addChild(this.skyLayer, this.worldLayer, this.foregroundLayer);
    }

    private makePool(blendMode: 'normal' | 'add'): SpritePool {
        const layer = new this.pixi.Container();
        layer.blendMode = blendMode;
        this.particleRoot.addChild(layer);
        return { layer, sprites: [], used: 0, shown: 0 };
    }

    private async install() {
        await new Promise((resolve) => { window.setTimeout(resolve, 0); });
        if (this.options.signal?.aborted || this.destroyed) return;
        this.resizeToHost();
        this.renderFrame();
        await linkPixiPrograms(this.pixi, this.app.renderer, this.app.stage, 'Kerala', this.options.signal);
        if (this.options.signal?.aborted || this.destroyed) return;
        this.options.host.appendChild(this.app.canvas);
        this.app.canvas.style.cssText = 'width:100%;height:100%;display:block';
        this.app.ticker.add(this.renderFrame);
        this.resizeObserver = new ResizeObserver(() => {
            if (this.destroyed || !this.resizeToHost()) return;
            if (!this.shouldRunLoop()) this.renderOnce();
        });
        this.resizeObserver.observe(this.options.host);
        this.app.renderer.render(this.app.stage);
        if (this.shouldRunLoop()) this.app.start();
    }

    private shouldRunLoop(): boolean {
        return !this.options.paused && !this.options.staticMode && !this.options.reducedMotion;
    }

    private resizeToHost(): boolean {
        if (this.destroyed) return false;
        const width = Math.max(this.options.host.clientWidth, MIN_WIDTH);
        const height = Math.max(this.options.host.clientHeight, MIN_HEIGHT);
        const resolution = this.options.isPreviewMode
            ? resolveBaseResolution(window.devicePixelRatio)
            : resolveLyricPixelRatio(resolveBaseResolution(window.devicePixelRatio), this.options.renderScale);

        const resolutionChanged = resolution !== this.renderResolution;
        if (width === this.width && height === this.height && !resolutionChanged) return false;
        this.width = width;
        this.height = height;
        this.renderResolution = resolution;
        this.app.renderer.resize(width, height, resolution);

        if (resolutionChanged) {
            this.textures.destroy();
            this.textures = createTextures(this.pixi, resolution);
            this.resetPools();
        }

        const pw = Math.max(1, Math.round(width * resolution));
        const ph = Math.max(1, Math.round(height * resolution));
        this.textCanvas.width = pw;
        this.textCanvas.height = ph;
        const prevTextTexture = this.textTexture;
        this.textTexture = new this.pixi.Texture({
            source: new this.pixi.CanvasSource({
                resource: this.textCanvas,
                resolution,
                autoGenerateMipmaps: false,
            }),
        });
        this.textSprite.texture = this.textTexture;
        prevTextTexture?.destroy(true);
        this.textSprite.width = width;
        this.textSprite.height = height;
        this.lastTextKey = '';
        this.lastFrameKey = '';
        return true;
    }

    private resetPools() {
        for (const pool of [this.normalPool, this.addPool]) {
            destroyPixiContainerChildren(pool.layer);
            pool.sprites = [];
            pool.used = 0;
            pool.shown = 0;
        }
    }

    private emitSprite(
        add: boolean,
        tex: Texture,
        x: number,
        y: number,
        w: number,
        h: number,
        rotation: number,
        alpha: number,
        tint: number,
    ) {
        const pool = add ? this.addPool : this.normalPool;
        if (this.normalPool.used + this.addPool.used >= MAX_PARTICLES) return;
        let sprite = pool.sprites[pool.used];
        if (!sprite) {
            sprite = new this.pixi.Sprite(tex);
            sprite.anchor.set(0.5);
            pool.layer.addChild(sprite);
            pool.sprites.push(sprite);
        }
        pool.used += 1;
        sprite.texture = tex;
        sprite.visible = true;
        sprite.position.set(x, y);
        sprite.width = w;
        sprite.height = h;
        sprite.rotation = rotation;
        sprite.alpha = clamp01(alpha);
        sprite.tint = tint;
    }

    private flushPools() {
        for (const pool of [this.normalPool, this.addPool]) {
            for (let i = pool.used; i < pool.shown; i++) {
                pool.sprites[i]!.visible = false;
            }
            pool.shown = pool.used;
            pool.used = 0;
        }
    }

    private updateSky(animTimeSec: number, frozen: boolean) {
        const { tuning, seeThrough } = this.options;
        const alpha = seeThrough ? 0 : clamp01(tuning.sky);
        this.skyLayer.visible = alpha > 0.01;
        if (!this.skyLayer.visible) return;
        const key = `${this.colors.skyTop}|${this.colors.skyMid}|${this.colors.skyHorizon}`;
        if (key !== this.skyKey) {
            this.skyKey = key;
            const prev = this.skyTex;
            this.skyTex = this.pixi.Texture.from(paintSkyCanvas(this.colors));
            this.skySprite.texture = this.skyTex;
            prev?.destroy(true);
        }
        this.skySprite.width = this.width;
        this.skySprite.height = this.height;
        this.skyLayer.alpha = alpha;

        // Ambient stars above the Western Ghats silhouette
        const starFactor = alpha * (tuning.palette === 'sunrise' ? 0.35 : 0.85);
        if (starFactor > 0.05) {
            for (const star of this.starPositions) {
                const twinkle = frozen
                    ? 0.45 + 0.25 * Math.sin(star.phase)
                    : 0.24 + 0.58 * (0.5 + 0.5 * Math.sin(animTimeSec * 1.2 + star.phase));
                const sPx = Math.max(4, star.size * 9);
                this.emitSprite(
                    true,
                    this.textures.star4,
                    star.sx * this.width,
                    star.sy * this.height,
                    sPx,
                    sPx,
                    star.phase,
                    twinkle * starFactor,
                    this.colors.mistHex,
                );
            }
        }
    }

    private drawMunnarLandscape(animTimeSec: number, bass: number, frozen: boolean) {
        const gfx = this.landscapeGfx;
        gfx.clear();
        const { tuning, seeThrough, isPreviewMode } = this.options;
        if (seeThrough) return;

        const w = this.width;
        const h = this.height;
        const motion = !frozen;
        const breeze = clamp01(tuning.breezeSway / 2);
        const shift = motion ? animTimeSec * 0.16 * (0.5 + breeze) : 0;
        const sampleRidgeY = (u: number, baseFrac: number, ampFrac: number, freqA: number, freqB: number, phase: number): number => {
            const hill = Math.sin(u * Math.PI * freqA + phase + shift * 0.25) * 0.62
                + Math.cos(u * Math.PI * freqB - phase * 0.7 - shift * 0.14) * 0.38;
            const pulseLift = motion ? bass * h * 0.015 * breeze : 0;
            return h * baseFrac - hill * h * ampFrac - pulseLift;
        };

        // Helper to draw a smooth terraced tea-hill ridge across viewport width
        const drawRidge = (
            baseFrac: number,
            ampFrac: number,
            freqA: number,
            freqB: number,
            phase: number,
            fillHex: number,
            fillAlpha: number,
            terraceColorHex?: number,
            terraceAlpha = 0,
        ) => {
            const steps = isPreviewMode ? 18 : 34;
            const ys: number[] = [];
            gfx.moveTo(0, h);
            for (let i = 0; i <= steps; i++) {
                const u = i / steps;
                const x = u * w;
                const y = sampleRidgeY(u, baseFrac, ampFrac, freqA, freqB, phase);
                ys.push(y);
                gfx.lineTo(x, y);
            }
            gfx.lineTo(w, h).closePath().fill({ color: fillHex, alpha: fillAlpha });

            // Subtle Munnar tea-plantation terraced contour rows along hillside
            if (terraceColorHex !== undefined && terraceAlpha > 0.01 && !isPreviewMode) {
                for (let row = 1; row <= 3; row++) {
                    const drop = row * Math.max(10, h * 0.022);
                    gfx.moveTo(0, ys[0]! + drop);
                    for (let i = 1; i <= steps; i++) {
                        gfx.lineTo((i / steps) * w, ys[i]! + drop);
                    }
                    gfx.stroke({ width: 1.2, color: terraceColorHex, alpha: terraceAlpha * (1 - row * 0.18) });
                }
            }
        };

        // 1. Far misty Anamudi / Western Ghats peaks
        drawRidge(0.61, 0.12, 2.2, 4.1, 0.4, this.colors.ridgeFarHex, 0.88);

        // 2. Shimmering Attukad / Lakkom waterfall cascading down far-left ridge cliff into valley mist
        if (tuning.showWaterfall && !isPreviewMode) {
            const wfU = 0.19;
            const wfX = w * wfU;
            const wfTop = sampleRidgeY(wfU, 0.61, 0.12, 2.2, 4.1, 0.4) + h * 0.015;
            const midRidgeAtWf = sampleRidgeY(wfU, 0.71, 0.095, 2.8, 5.2, 1.9);
            const wfBot = Math.max(wfTop + 28, midRidgeAtWf + h * 0.02);
            const wfW = Math.max(9, w * 0.014);
            gfx.moveTo(wfX - wfW * 0.34, wfTop)
                .lineTo(wfX + wfW * 0.34, wfTop)
                .lineTo(wfX + wfW * 0.85, wfBot)
                .lineTo(wfX - wfW * 0.85, wfBot)
                .closePath()
                .fill({ color: this.colors.waterfallHex, alpha: 0.34 + bass * 0.18 });

            const streakCount = 5;
            for (let s = 0; s < streakCount; s++) {
                const progress = motion ? ((animTimeSec * 0.9 + s / streakCount) % 1) : (s / streakCount);
                const sy = wfTop + progress * (wfBot - wfTop);
                const sh = (wfBot - wfTop) * 0.22;
                gfx.moveTo(wfX + (s - 2) * (wfW * 0.22), sy)
                    .lineTo(wfX + (s - 2) * (wfW * 0.22), Math.min(wfBot, sy + sh))
                    .stroke({ width: 1.6, color: 0xffffff, alpha: 0.52 * (1 - progress * 0.45) });
            }

            // Soft waterfall base mist plume right behind mid tea slope
            this.emitSprite(false, this.textures.mist, wfX, midRidgeAtWf + 4, wfW * 7.2, h * 0.08, 0, 0.28 + bass * 0.14, this.colors.mistHex);
        }

        // 3. Mid terraced tea plantation slopes (with gentle contour highlights)
        drawRidge(0.71, 0.095, 2.8, 5.2, 1.9, this.colors.ridgeMidHex, 0.94, this.colors.teaHighlightHex, 0.24 + (motion ? bass * 0.15 : 0));

        // 4. Foreground rolling tea garden ridges & rounded tea bushes silhouette
        drawRidge(0.84, 0.065, 3.1, 6.4, 3.3, this.colors.ridgeNearHex, 0.98, this.colors.teaHighlightHex, 0.16);
    }

    private emitBlossomsMistAndPetals(animTimeSec: number, bass: number) {
        const { tuning, isPreviewMode, seeThrough } = this.options;
        const unit = Math.min(this.width, this.height);
        const w = this.width;
        const h = this.height;

        // 1. Drifting Munnar valley mist wisps gliding softly between hills
        const mistScale = clamp01(tuning.mistDensity / 2);
        if (!seeThrough && mistScale > 0.01) {
            for (const wisp of this.show.mists) {
                const spanX = 1 + wisp.widthFrac;
                const rawU = (wisp.baseX + animTimeSec * wisp.speed) % spanX;
                const x = ((rawU < 0 ? rawU + spanX : rawU) - wisp.widthFrac * 0.5) * w;
                const y = (wisp.baseY + Math.sin(animTimeSec * 0.35 + wisp.baseX * 6) * 0.015) * h;
                this.emitSprite(
                    false,
                    this.textures.mist,
                    x,
                    y,
                    w * wisp.widthFrac,
                    h * wisp.heightFrac,
                    0,
                    wisp.alpha * (1.2 + bass * 0.5) * mistScale,
                    this.colors.mistHex,
                );
            }
        }

        // 2. Deterministic Neelakurinji flower halo & valley firefly blooms synced to lyric phrases
        const bloomScale = clamp01(tuning.fireflyAmount / 2);
        if (bloomScale > 0.01) {
            for (const bloom of this.show.blooms) {
                if (animTimeSec >= bloom.riseAt && animTimeSec < bloom.at) {
                    const rise = sampleMunnarRiseTrail(bloom, w, h, animTimeSec);
                    if (rise) {
                        this.emitSprite(true, this.textures.glow, rise.x, rise.y, 20, 20, 0, rise.alpha * bloomScale, this.colors.frameHex);
                    }
                    continue;
                }
                const dt = animTimeSec - bloom.at;
                if (dt < 0 || dt > bloom.duration) continue;

                const ox = bloom.sx * w;
                const oy = bloom.sy * h;
                const maxCount = Math.max(4, Math.floor(bloom.motes.length * clamp01(tuning.fireflyAmount * 0.55 + 0.12)));
                const step = Math.max(1, Math.floor(bloom.motes.length / maxCount));
                for (let i = 0; i < bloom.motes.length; i += step) {
                    const mote = bloom.motes[i]!;
                    const s = sampleMunnarMote(mote, ox, oy, unit, dt);
                    if (s.alpha <= 0.02) continue;
                    const color = pickMoteColor(this.colors, mote.colorIndex);
                    const sz = mote.size * (isPreviewMode ? 0.72 : 1.15);
                    this.emitSprite(true, this.textures.glow, s.x, s.y, sz * 2.6, sz * 2.6, 0, s.alpha * 0.52 * bloomScale, color);
                    this.emitSprite(false, this.textures.dot, s.x, s.y, sz, sz, 0, s.alpha * bloomScale, color);
                }
            }
        }

        // 3. Drifting Neelakurinji & tea petals on cool mountain breeze
        const breezeScale = clamp01(tuning.breezeSway / 2);
        if (breezeScale > 0.02 && !isPreviewMode) {
            const pArr = this.colors.petalHexes;
            for (const petal of this.show.petals) {
                const cy = (petal.baseX + animTimeSec * petal.speed) % 1.08;
                const y = (cy - 0.04) * h;
                const x = (petal.baseX + Math.sin(animTimeSec * 0.8 + petal.phase) * petal.swayAmp) * w;
                const col = pArr[petal.colorIndex % pArr.length] ?? this.colors.frameHex;
                const ps = petal.size * (0.85 + bass * 0.25);
                this.emitSprite(false, this.textures.petal, x, y, ps * 1.35, ps, animTimeSec * petal.spinSpeed, 0.55 * breezeScale, col);
            }
        }
    }

    private drawMountainFrame() {
        const key = `${this.width}x${this.height}|${this.options.tuning.mountainFrame}|${this.colors.frameHex}`;
        if (key === this.lastFrameKey) return;
        this.lastFrameKey = key;
        const gfx = this.frameGfx;
        gfx.clear();
        if (!this.options.tuning.mountainFrame || this.options.isPreviewMode) return;

        const pad = Math.max(10, Math.round(Math.min(this.width, this.height) * 0.02));
        const innerPad = pad + 5;
        gfx.rect(pad, pad, this.width - pad * 2, this.height - pad * 2)
            .stroke({ width: 1.8, color: this.colors.frameHex, alpha: 0.62 });
        gfx.rect(innerPad, innerPad, this.width - innerPad * 2, this.height - innerPad * 2)
            .stroke({ width: 1, color: this.colors.mistHex, alpha: 0.28 });
    }

    private drawLyrics(timeSec: number, pulse: number) {
        const { lyrics, showText, isPreviewMode, staticMode, reducedMotion, isDaylight, song } = this.options;
        const fontFamily = resolveThemeFontStack(song.theme);
        const weight = Math.max(700, resolveThemeFontWeight(song.theme, 700));
        const fontStatus = typeof document !== 'undefined' && document.fonts ? document.fonts.status : 'loaded';

        const active = lyrics.activeLine;
        const tokenState = showText && active
            ? `${Math.round(timeSec * 30)}:${active.tokens.length}:${active.line.startTime}`
            : 'idle';
        const key = [
            this.width,
            this.height,
            this.renderResolution,
            showText ? 1 : 0,
            isDaylight ? 1 : 0,
            this.options.tuning.palette,
            this.colors.litCore,
            this.colors.unlitInk,
            Math.round(this.options.tuning.textMotion * 20),
            lyrics.lyricsFontScale,
            active?.line.fullText ?? '',
            lyrics.waitingLabel,
            lyrics.songTitle,
            lyrics.songArtist,
            fontStatus,
            tokenState,
        ].join('|');
        if (key === this.lastTextKey) return;
        this.lastTextKey = key;

        const ctx = this.textCtx;
        const res = this.renderResolution;
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, this.textCanvas.width, this.textCanvas.height);
        ctx.setTransform(res, 0, 0, res, 0, 0);

        const w = this.width;
        const h = this.height;

        if (!isPreviewMode && (lyrics.songTitle || lyrics.songArtist)) {
            const padX = Math.max(74, w * 0.055);
            const padY = Math.max(22, h * 0.045);
            const hudSize = Math.max(10, Math.min(14, Math.round(h * 0.017)));
            const badge = 'KERALA // MUNNAR HILLS';
            const meta = `${lyrics.songTitle}${lyrics.songArtist ? ` — ${lyrics.songArtist}` : ''}`.toUpperCase();
            const maxHudW = Math.max(100, w - padX * 2);

            ctx.font = `700 ${hudSize}px ui-monospace, Consolas, monospace`;
            ctx.textBaseline = 'top';
            ctx.textAlign = 'left';
            ctx.fillStyle = this.colors.frameCss;
            ctx.fillText(badge, padX, padY, maxHudW);
            const leftW = ctx.measureText(badge).width;
            const rightW = ctx.measureText(meta).width;
            ctx.fillStyle = this.colors.mutedHud;
            if (leftW + rightW + 24 <= maxHudW) {
                ctx.textAlign = 'right';
                ctx.fillText(meta, w - padX, padY, maxHudW - leftW - 24);
            } else {
                ctx.fillText(meta, padX, padY + hudSize * 1.45, maxHudW);
            }
        }

        if (showText) {
            const scale = Math.max(0.72, Math.min(1.6, lyrics.lyricsFontScale));
            const baseSize = isPreviewMode
                ? Math.max(18, Math.round(h * 0.14))
                : Math.max(24, Math.min(68, Math.round(Math.min(w * 0.05, h * 0.072) * scale)));
            ctx.font = `${weight} ${baseSize}px ${fontFamily}`;
            ctx.textBaseline = 'middle';

            if (!active || active.tokens.length === 0) {
                const waitSize = Math.max(16, Math.round(baseSize * 0.56));
                ctx.font = `600 ${waitSize}px ${fontFamily}`;
                ctx.textAlign = 'center';
                ctx.fillStyle = this.colors.unlitInk;
                ctx.fillText(lyrics.waitingLabel, w * 0.5, h * 0.44, w * 0.8);
            } else {
                const maxLineW = w * 0.82;
                type RowItem = { text: string; tok: KeralaPreparedLine['tokens'][number]; x: number; w: number };
                const rows: Array<{ items: RowItem[]; width: number }> = [];
                let cur: RowItem[] = [];
                let curW = 0;

                const pushPiece = (tok: KeralaPreparedLine['tokens'][number], pieceText: string, addLeadSpace: boolean) => {
                    const drawText = addLeadSpace && cur.length > 0 ? ` ${pieceText}` : pieceText;
                    const pw = Math.max(2, ctx.measureText(drawText).width);
                    if (cur.length > 0 && curW + pw > maxLineW) {
                        rows.push({ items: cur, width: curW });
                        cur = [];
                        curW = 0;
                        const cleanW = Math.max(2, ctx.measureText(pieceText).width);
                        cur.push({ text: pieceText, tok, x: 0, w: cleanW });
                        curW = cleanW;
                    } else {
                        cur.push({ text: drawText, tok, x: curW, w: pw });
                        curW += pw;
                    }
                };

                for (const tok of active.tokens) {
                    const cleanW = Math.max(2, ctx.measureText(tok.text).width);
                    if (cleanW > maxLineW) {
                        const glyphs = splitLyricGraphemes(tok.text);
                        let chunk = '';
                        let firstChunk = true;
                        for (const g of glyphs) {
                            const nextChunk = chunk + g;
                            if (chunk && ctx.measureText(nextChunk).width > maxLineW) {
                                pushPiece(tok, chunk, firstChunk && Boolean(tok.spaceBefore));
                                firstChunk = false;
                                chunk = g;
                            } else {
                                chunk = nextChunk;
                            }
                        }
                        if (chunk) pushPiece(tok, chunk, firstChunk && Boolean(tok.spaceBefore));
                    } else {
                        pushPiece(tok, tok.text, Boolean(tok.spaceBefore));
                    }
                }
                if (cur.length > 0) rows.push({ items: cur, width: curW });

                const lineH = baseSize * 1.24;
                const totalH = rows.length * lineH;
                const centerY = h * (isPreviewMode ? 0.46 : 0.42);
                const startY = centerY - totalH * 0.5 + lineH * 0.5;
                const motion = staticMode || reducedMotion ? 0 : this.options.tuning.textMotion;

                ctx.textAlign = 'left';
                ctx.lineJoin = 'round';
                ctx.lineCap = 'round';

                for (let r = 0; r < rows.length; r++) {
                    const row = rows[r]!;
                    const rowX = (w - row.width) * 0.5;
                    const rowY = startY + r * lineH;

                    for (const item of row.items) {
                        const { tok } = item;
                        const isActive = timeSec >= tok.startTime && timeSec <= tok.endTime;
                        const isPast = timeSec > tok.endTime;
                        const span = Math.max(0.04, tok.endTime - tok.startTime);
                        const prog = clamp01((timeSec - tok.startTime) / span);
                        const x = rowX + item.x;
                        const lift = motion > 0 && isActive ? -Math.sin(prog * Math.PI) * 5 * clamp01(motion) : 0;
                        const y = rowY + lift;

                        if (!isPast && !isActive) {
                            ctx.fillStyle = this.colors.unlitInk;
                            ctx.fillText(item.text, x, y);
                        } else {
                            ctx.strokeStyle = this.colors.litGlow;
                            ctx.globalAlpha = isActive ? 0.72 + pulse * 0.24 : 0.42;
                            ctx.lineWidth = Math.max(3, baseSize * (isActive ? 0.13 : 0.08));
                            ctx.strokeText(item.text, x, y);

                            ctx.fillStyle = this.colors.litCore;
                            ctx.globalAlpha = isActive ? 1 : 0.9;
                            ctx.fillText(item.text, x, y);
                            ctx.globalAlpha = 1;
                        }
                    }
                }
            }
        }
        ctx.restore();
        this.textTexture?.source.update();
    }

    private applyBloom(bass: number, pulse: number, frozen: boolean) {
        const strength = clamp01(this.options.tuning.bloom * 0.44 + (frozen ? 0 : pulse * 0.22 * clamp01(this.options.tuning.bloom))) * 1.35;
        if (strength <= 0.02 || this.options.isPreviewMode) {
            if (this.worldLayer.filters?.length) this.worldLayer.filters = [];
            return;
        }
        if (!this.bloomFilter) {
            this.bloomFilter = createBloomFilter(this.pixi, {
                strength,
                threshold: 0.46,
                knee: 0.3,
                levels: 4,
                spread: 0.85,
                tint: [0.92, 0.98, 1],
                padding: 0,
            });
            this.bloomFilter.resolution = 'inherit';
            this.bloomFilter.antialias = 'inherit';
            this.bloomArea = new this.pixi.Rectangle();
        }
        this.bloomFilter.options.strength = strength + (frozen ? 0 : bass * 0.14);
        this.bloomArea!.x = 0;
        this.bloomArea!.y = 0;
        this.bloomArea!.width = this.width;
        this.bloomArea!.height = this.height;
        this.worldLayer.filterArea = this.bloomArea!;
        if (!this.worldLayer.filters?.includes(this.bloomFilter)) {
            this.worldLayer.filters = [this.bloomFilter];
        }
    }

    private renderFrame = () => {
        if (this.destroyed || this.width === 0) return;
        const timeSec = this.options.currentTime.get();
        const frozen = this.options.staticMode || this.options.reducedMotion;
        const rawPower = this.options.audioPower.get();
        const rawBass = this.options.audioBands.bass.get();
        if (rawPower > 1 || rawBass > 1) {
            this.byteScaleAudio = true;
        }
        const power = frozen || this.options.paused ? 0 : normalizeKeralaAudio(rawPower, this.byteScaleAudio);
        const bass = frozen || this.options.paused ? 0 : normalizeKeralaAudio(rawBass, this.byteScaleAudio);
        const pulse = frozen || this.options.paused ? 0 : clamp01(power * 0.6 + bass * 0.6);
        const animTimeSec = frozen ? 1.2 : timeSec;

        this.updateSky(animTimeSec, frozen);
        this.drawMunnarLandscape(animTimeSec, bass, frozen);
        this.emitBlossomsMistAndPetals(animTimeSec, bass);
        this.flushPools();
        this.applyBloom(bass, pulse, frozen);
        this.drawLyrics(timeSec, pulse);
        this.drawMountainFrame();
    };

    renderOnce() {
        if (this.destroyed || this.width === 0 || !this.app.canvas.isConnected) return;
        this.renderFrame();
        this.app.renderer.render(this.app.stage);
    }

    async swapSong(song: KeralaSongContext): Promise<boolean> {
        if (this.destroyed) return false;
        this.options.song = song;
        this.show = compileKeralaMunnarShow(song.lines, song.seed);
        this.colors = resolveKeralaColors(this.options.tuning.palette, song.theme, this.options.isDaylight);
        this.lastTextKey = '';
        this.lastFrameKey = '';
        if (!this.shouldRunLoop()) this.renderOnce();
        return true;
    }

    setLyrics(lyrics: KeralaLyricsFrame) {
        if (this.destroyed || this.options.lyrics === lyrics) return;
        this.options.lyrics = lyrics;
        if (!this.shouldRunLoop()) this.renderOnce();
    }

    setTuning(tuning: KeralaTuning) {
        if (this.destroyed || this.options.tuning === tuning) return;
        this.options.tuning = tuning;
        this.colors = resolveKeralaColors(tuning.palette, this.options.song.theme, this.options.isDaylight);
        if (!this.shouldRunLoop()) this.renderOnce();
    }

    setRenderScale(scale: LyricRenderScale) {
        if (this.destroyed || scale === this.options.renderScale) return;
        this.options.renderScale = scale;
        if (this.width > 0 && this.resizeToHost() && !this.shouldRunLoop()) this.renderOnce();
    }

    setAudioSources(audioPower: MotionValue<number>, audioBands: AudioBands) {
        if (this.destroyed || (this.options.audioPower === audioPower && this.options.audioBands === audioBands)) return;
        this.byteScaleAudio = false;
        this.options.audioPower = audioPower;
        this.options.audioBands = audioBands;
    }

    setFlags(flags: {
        isDaylight: boolean;
        showText: boolean;
        seeThrough: boolean;
        staticMode: boolean;
        reducedMotion: boolean;
        paused: boolean;
    }) {
        if (this.destroyed) return;
        const wasRunning = this.shouldRunLoop();
        const themeChanged = this.options.isDaylight !== flags.isDaylight;
        Object.assign(this.options, flags);
        if (themeChanged) {
            this.colors = resolveKeralaColors(this.options.tuning.palette, this.options.song.theme, flags.isDaylight);
            this.lastTextKey = '';
            this.lastFrameKey = '';
        }
        const nowRunning = this.shouldRunLoop();
        if (wasRunning && !nowRunning) {
            this.app.stop();
            this.renderOnce();
        } else if (!wasRunning && nowRunning) {
            this.app.start();
        } else if (!nowRunning) {
            this.renderOnce();
        }
    }

    destroy() {
        if (this.destroyed) return;
        this.destroyed = true;
        this.resizeObserver?.disconnect();
        this.resizeObserver = null;
        this.app.stop();
        this.app.ticker.remove(this.renderFrame);
        this.skyTex?.destroy(true);
        this.skyTex = null;
        this.textTexture?.destroy(true);
        this.textTexture = null;
        this.textures.destroy();
        if (this.worldLayer) this.worldLayer.filters = [];
        this.bloomFilter?.destroy();
        this.bloomFilter = null;
        destroyPixiDisplayTree(this.app.stage as unknown as PixiDisplayNode);
        this.app.destroy({ removeView: true });
    }
}
