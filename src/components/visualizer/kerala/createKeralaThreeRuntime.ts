import type { MotionValue } from 'framer-motion';
import * as THREE from 'three';
import type { AudioBands, Line, LyricRenderScale, Theme } from '../../../types';
import { resolveThemeFontStack, resolveThemeFontWeight } from '../../../utils/fontStacks';
import { resolveLyricPixelRatio } from '../../../utils/lyricRenderQuality';
import { splitLyricGraphemes } from '../../../utils/lyrics/graphemeTiming';
import { resolveKeralaColors, type KeralaResolvedColors } from './keralaPalette';
import {
    createFireflySwarm,
    createKurinjiHeroSwarm,
    stepFireflies,
    stepKurinjiSwarm,
    stepSpring,
    type FireflyPhysicsBody,
    type KurinjiHeroBody,
    type SpringValue,
    type WordSpringState,
} from './keralaPhysics';
import {
    createKeralaRng,
    normalizeKeralaAudio,
    type KeralaPreparedLine,
} from './keralaSceneModel';
import {
    buildMunnarRidgeGeometry,
    createFireflyGlowTexture,
    createLightFogTexture,
    createNeelakurinjiFlowerGeometry,
    evaluateMunnarRidgeHeight,
} from './keralaThreeGeometry';
import type { KeralaTuning } from './types';

// src/components/visualizer/kerala/createKeralaThreeRuntime.ts
// Three.js WebGL 3D Kerala Munnar runtime: layered Western Ghats tea hills, sculpted 3D Neelakurinji
// blossoms on spring-wind slopes & free flight, volumetric light fog, physics fireflies crossing fog depths,
// Attukad waterfall shimmer, and pro motion-graphics 3D floating lyric typography with per-word springs.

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
    onContextLost?: () => void;
}

interface SlopeBlossomAnchor {
    x: number;
    y: number;
    z: number;
    scale: number;
    phase: number;
    tiltX: number;
    tiltY: number;
}

interface FogSheetSpec {
    mesh: THREE.Mesh;
    baseX: number;
    baseY: number;
    z: number;
    speed: number;
    baseOpacity: number;
    phase: number;
}

interface RidgeLayer {
    mesh: THREE.Mesh;
    contours: THREE.LineSegments;
    mat: THREE.MeshStandardMaterial;
    contourMat: THREE.LineBasicMaterial;
    baseZ: number;
}

interface WrappedWordItem {
    idx: number;
    text: string;
    tok: KeralaPreparedLine['tokens'][number];
    x: number;
    w: number;
}

interface CachedWrappedLayout {
    cacheKey: string;
    baseSize: number;
    rows: Array<{ items: WrappedWordItem[]; width: number }>;
}

const MAX_FIREFLIES = 180;
const SLOPE_BLOSSOMS = 140;
const HERO_BLOSSOMS = 38;
const TEXT_CANVAS_W = 2048;
const TEXT_CANVAS_H = 680;
const PLANE_WORLD_W = 24;
const CAMERA_FOV_DEG = 44;
const clamp01 = (v: number): number => (v <= 0 ? 0 : v >= 1 ? 1 : v);

const resolveBaseResolution = (dpr: number): number => {
    const safeDpr = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
    const isNarrow = typeof window !== 'undefined' && window.innerWidth <= 900;
    return Math.min(isNarrow ? 1.5 : 2, safeDpr);
};

const paintSkyTexture = (colors: KeralaResolvedColors): THREE.CanvasTexture => {
    const canvas = document.createElement('canvas');
    canvas.width = 4;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('[KeralaThreeRuntime] 2D context unavailable for sky texture');
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0, colors.skyTop);
    grad.addColorStop(0.55, colors.skyMid);
    grad.addColorStop(1, colors.skyHorizon);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
};

export class KeralaThreeRuntime {
    private destroyed = false;
    private contextLost = false;
    private resizeObserver: ResizeObserver | null = null;
    private rafId = 0;
    private lastPerfMs = 0;
    private width = 0;
    private height = 0;
    private renderResolution = 1;
    private colors: KeralaResolvedColors;
    private byteScaleAudio = false;

    private renderer: THREE.WebGLRenderer | null = null;
    private scene: THREE.Scene | null = null;
    private camera: THREE.PerspectiveCamera | null = null;
    private fog: THREE.FogExp2 | null = null;
    private keyLight: THREE.DirectionalLight | null = null;
    private rimLight: THREE.DirectionalLight | null = null;
    private hemiLight: THREE.HemisphereLight | null = null;

    private skyPlane: THREE.Mesh | null = null;
    private skyMat: THREE.MeshBasicMaterial | null = null;
    private skyTex: THREE.CanvasTexture | null = null;
    private skyKey = '';

    private ridges: RidgeLayer[] = [];
    private waterfallMesh: THREE.Mesh | null = null;
    private waterfallMat: THREE.MeshBasicMaterial | null = null;
    private waterfallSplash: THREE.Mesh | null = null;
    private waterfallSplashMat: THREE.MeshBasicMaterial | null = null;

    private fogTexture: THREE.CanvasTexture | null = null;
    private fireflyTexture: THREE.CanvasTexture | null = null;
    private fogSheets: FogSheetSpec[] = [];

    private kurinjiGeom: THREE.BufferGeometry | null = null;
    private kurinjiSlopeMat: THREE.MeshStandardMaterial | null = null;
    private kurinjiHeroMat: THREE.MeshStandardMaterial | null = null;
    private slopeKurinjiMesh: THREE.InstancedMesh | null = null;
    private heroKurinjiMesh: THREE.InstancedMesh | null = null;
    private slopeAnchors: SlopeBlossomAnchor[] = [];

    private fireflySwarm: FireflyPhysicsBody[] = [];
    private heroKurinjiSwarm: KurinjiHeroBody[] = [];
    private fireflyGeom: THREE.BufferGeometry | null = null;
    private fireflyMat: THREE.PointsMaterial | null = null;
    private fireflyPoints: THREE.Points | null = null;
    private fireflyPositions = new Float32Array(MAX_FIREFLIES * 3);
    private fireflyColors = new Float32Array(MAX_FIREFLIES * 3);

    private textCanvas: HTMLCanvasElement | null = null;
    private textCtx: CanvasRenderingContext2D | null = null;
    private textTexture: THREE.CanvasTexture | null = null;
    private textPlane: THREE.Mesh | null = null;
    private textMat: THREE.MeshBasicMaterial | null = null;

    private hudCanvas: HTMLCanvasElement | null = null;
    private hudCtx: CanvasRenderingContext2D | null = null;
    private lastHudKey = '';
    private lastTextKey = '';
    private lastTextActiveVisualKey = '';
    private cachedWrappedLayout: CachedWrappedLayout | null = null;

    private camXSpring: SpringValue = { x: 0, v: 0 };
    private camYSpring: SpringValue = { x: 2.2, v: 0 };
    private camZSpring: SpringValue = { x: 22, v: 0 };
    private textTiltYSpring: SpringValue = { x: 0, v: 0 };
    private textTiltXSpring: SpringValue = { x: 0, v: 0 };
    private textScaleSpring: SpringValue = { x: 1, v: 0 };
    private wordSprings = new Map<string, WordSpringState>();
    private activeLineStamp = '';

    private dummyObj = new THREE.Object3D();
    private tmpColor = new THREE.Color();
    private disposableGeometries: THREE.BufferGeometry[] = [];
    private disposableMaterials: THREE.Material[] = [];

    private handleContextLostBound = (event: Event) => {
        event.preventDefault();
        this.contextLost = true;
        this.stopLoop();
        console.warn('[KeralaThreeRuntime] WebGL context lost');
        this.options.onContextLost?.();
    };

    private handleContextRestoredBound = () => {
        if (this.destroyed) return;
        this.contextLost = false;
        this.lastHudKey = '';
        this.lastTextKey = '';
        this.lastTextActiveVisualKey = '';
        if (this.textTexture) this.textTexture.needsUpdate = true;
        if (this.shouldRunLoop()) this.startLoop();
        else this.renderOnce();
    };

    private constructor(private readonly options: KeralaRuntimeOptions) {
        this.colors = resolveKeralaColors(options.tuning.palette, options.song.theme, options.isDaylight);
        this.fireflySwarm = createFireflySwarm(options.song.seed, MAX_FIREFLIES);
        this.heroKurinjiSwarm = createKurinjiHeroSwarm(options.song.seed, HERO_BLOSSOMS);
    }

    static async create(options: KeralaRuntimeOptions): Promise<KeralaThreeRuntime> {
        await new Promise((resolve) => { window.setTimeout(resolve, 0); });
        if (options.signal?.aborted) {
            throw new DOMException('Kerala runtime creation cancelled', 'AbortError');
        }

        const runtime = new KeralaThreeRuntime(options);
        try {
            runtime.initRendererAndScene();
            if (options.signal?.aborted) {
                runtime.destroy();
                throw new DOMException('Kerala runtime creation cancelled', 'AbortError');
            }
            runtime.install();
            return runtime;
        } catch (error) {
            runtime.destroy();
            throw error;
        }
    }

    private initRendererAndScene() {
        const width = Math.max(this.options.host.clientWidth, 1);
        const height = Math.max(this.options.host.clientHeight, 1);
        const resolution = this.options.isPreviewMode
            ? resolveBaseResolution(window.devicePixelRatio)
            : resolveLyricPixelRatio(resolveBaseResolution(window.devicePixelRatio), this.options.renderScale);

        this.width = 0;
        this.height = 0;
        this.renderResolution = resolution;

        const renderer = new THREE.WebGLRenderer({
            antialias: this.options.antialias,
            alpha: true,
            powerPreference: 'high-performance',
        });
        this.renderer = renderer;
        renderer.setPixelRatio(resolution);
        renderer.setSize(width, height, false);
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.05 + clamp01(this.options.tuning.bloom / 2) * 0.25;
        renderer.setClearColor(this.colors.ridgeNearHex, this.options.seeThrough ? 0 : 1);
        renderer.domElement.addEventListener('webglcontextlost', this.handleContextLostBound);
        renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestoredBound);

        const scene = new THREE.Scene();
        this.scene = scene;
        this.fog = new THREE.FogExp2(this.colors.ridgeFarHex, 0.014);
        scene.fog = this.fog;

        this.camera = new THREE.PerspectiveCamera(CAMERA_FOV_DEG, width / Math.max(1, height), 0.1, 160);
        this.camera.position.set(0, 2.2, 22);
        this.camera.lookAt(0, 1.3, -12);

        this.hemiLight = new THREE.HemisphereLight(this.colors.mistHex, this.colors.ridgeNearHex, 1.1);
        this.keyLight = new THREE.DirectionalLight(this.colors.mistHex, 1.45);
        this.keyLight.position.set(-14, 18, 12);
        this.rimLight = new THREE.DirectionalLight(this.colors.kurinjiRimHex, 1.35);
        this.rimLight.position.set(16, 12, -32);
        scene.add(this.hemiLight, this.keyLight, this.rimLight);

        this.fogTexture = createLightFogTexture();
        this.fireflyTexture = createFireflyGlowTexture();

        this.buildSkyLayer(scene);
        this.buildMountainRidgesAndWaterfall(scene);
        this.buildVolumetricLightFog(scene);
        this.buildNeelakurinjiBlossoms(scene);
        this.buildFireflySystem(scene);
        this.build3DLyricPlane(scene);
        this.initHudOverlay();
    }

    private buildSkyLayer(scene: THREE.Scene) {
        const skyGeom = new THREE.PlaneGeometry(280, 150);
        this.disposableGeometries.push(skyGeom);
        this.skyTex = paintSkyTexture(this.colors);
        this.skyKey = `${this.colors.skyTop}|${this.colors.skyMid}|${this.colors.skyHorizon}`;
        this.skyMat = new THREE.MeshBasicMaterial({
            map: this.skyTex,
            depthWrite: false,
            fog: false,
            transparent: true,
        });
        this.disposableMaterials.push(this.skyMat);
        this.skyPlane = new THREE.Mesh(skyGeom, this.skyMat);
        this.skyPlane.position.set(0, 14, -95);
        this.skyPlane.renderOrder = -10;
        scene.add(this.skyPlane);
    }

    private buildMountainRidgesAndWaterfall(scene: THREE.Scene) {
        const ridgeSpecs = [
            { z: -64, width: 150, depth: 20, baseY: -3.2, bottomY: -28, ampY: 5.8, fA: 2.2, fB: 4.1, phase: 0.4, rows: 3, color: this.colors.ridgeFarHex },
            { z: -42, width: 126, depth: 17, baseY: -4.2, bottomY: -28, ampY: 4.5, fA: 2.6, fB: 4.8, phase: 1.5, rows: 4, color: this.colors.ridgeMidHex },
            { z: -24, width: 102, depth: 14, baseY: -5.2, bottomY: -28, ampY: 3.4, fA: 2.9, fB: 5.5, phase: 2.4, rows: 5, color: this.colors.ridgeMidHex },
            { z: -10, width: 88, depth: 14, baseY: -6.4, bottomY: -28, ampY: 2.4, fA: 3.2, fB: 6.2, phase: 3.4, rows: 4, color: this.colors.ridgeNearHex },
        ];

        for (const spec of ridgeSpecs) {
            const { terrain, contours } = buildMunnarRidgeGeometry({
                width: spec.width,
                depthSpan: spec.depth,
                baseY: spec.baseY,
                bottomY: spec.bottomY,
                ampY: spec.ampY,
                freqA: spec.fA,
                freqB: spec.fB,
                phase: spec.phase,
                terraceRows: spec.rows,
            });
            const mat = new THREE.MeshStandardMaterial({
                color: spec.color,
                roughness: 0.88,
                metalness: 0.04,
            });
            const mesh = new THREE.Mesh(terrain, mat);
            mesh.position.set(0, 0, spec.z);

            const contourMat = new THREE.LineBasicMaterial({
                color: this.colors.teaHighlightHex,
                transparent: true,
                opacity: 0.28,
            });
            const lineSeg = new THREE.LineSegments(contours, contourMat);
            lineSeg.position.set(0, 0, spec.z);

            this.disposableGeometries.push(terrain, contours);
            this.disposableMaterials.push(mat, contourMat);
            scene.add(mesh, lineSeg);
            this.ridges.push({ mesh, contours: lineSeg, mat, contourMat, baseZ: spec.z });
        }

        // Attukad cliff waterfall pouring between far and mid ridges into a luminous mist pool
        const wfGeom = new THREE.PlaneGeometry(2.6, 13.5);
        this.disposableGeometries.push(wfGeom);
        this.waterfallMat = new THREE.MeshBasicMaterial({
            color: this.colors.waterfallHex,
            transparent: true,
            opacity: 0.44,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
        });
        this.disposableMaterials.push(this.waterfallMat);
        this.waterfallMesh = new THREE.Mesh(wfGeom, this.waterfallMat);
        this.waterfallMesh.position.set(-25, -3.8, -53);
        this.waterfallMesh.rotation.x = -0.22;
        this.waterfallMesh.frustumCulled = false;

        const splashGeom = new THREE.PlaneGeometry(16, 6);
        this.disposableGeometries.push(splashGeom);
        this.waterfallSplashMat = new THREE.MeshBasicMaterial({
            map: this.fogTexture,
            color: this.colors.mistHex,
            transparent: true,
            opacity: 0.56,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        this.disposableMaterials.push(this.waterfallSplashMat);
        this.waterfallSplash = new THREE.Mesh(splashGeom, this.waterfallSplashMat);
        this.waterfallSplash.position.set(-25, -8.8, -49);
        this.waterfallSplash.frustumCulled = false;
        scene.add(this.waterfallMesh, this.waterfallSplash);
    }

    private buildVolumetricLightFog(scene: THREE.Scene) {
        const fogGeom = new THREE.PlaneGeometry(42, 11.5);
        this.disposableGeometries.push(fogGeom);
        const specs = [
            { x: -16, y: -1.4, z: -48, speed: 0.42, op: 0.36, phase: 0.3 },
            { x: 14, y: 0.6, z: -36, speed: -0.34, op: 0.32, phase: 1.5 },
            { x: -6, y: -2.8, z: -22, speed: 0.3, op: 0.36, phase: 2.7 },
            { x: 18, y: -2.0, z: -15, speed: -0.26, op: 0.3, phase: 3.9 },
            { x: -18, y: 2.2, z: -8, speed: 0.22, op: 0.24, phase: 4.8 },
            { x: 6, y: -3.4, z: -4, speed: 0.38, op: 0.28, phase: 5.5 },
            { x: -2, y: 0.9, z: 3.8, speed: -0.18, op: 0.18, phase: 0.9 },
        ];

        for (const s of specs) {
            const mat = new THREE.MeshBasicMaterial({
                map: this.fogTexture,
                color: this.colors.mistHex,
                transparent: true,
                opacity: s.op,
                depthWrite: false,
                fog: false,
            });
            this.disposableMaterials.push(mat);
            const mesh = new THREE.Mesh(fogGeom, mat);
            mesh.position.set(s.x, s.y, s.z);
            mesh.frustumCulled = false;
            scene.add(mesh);
            this.fogSheets.push({
                mesh,
                baseX: s.x,
                baseY: s.y,
                z: s.z,
                speed: s.speed,
                baseOpacity: s.op,
                phase: s.phase,
            });
        }
    }

    private buildNeelakurinjiBlossoms(scene: THREE.Scene) {
        this.kurinjiGeom = createNeelakurinjiFlowerGeometry();
        this.disposableGeometries.push(this.kurinjiGeom);

        this.kurinjiSlopeMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.35,
            metalness: 0.08,
            emissive: new THREE.Color(this.colors.kurinjiHex),
            emissiveIntensity: 0.32,
            side: THREE.DoubleSide,
        });
        this.kurinjiHeroMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.25,
            metalness: 0.12,
            emissive: new THREE.Color(this.colors.kurinjiRimHex),
            emissiveIntensity: 0.45,
            side: THREE.DoubleSide,
        });
        this.disposableMaterials.push(this.kurinjiSlopeMat, this.kurinjiHeroMat);

        const rng = createKeralaRng(`${this.options.song.seed}:slope-kurinji`);
        this.slopeKurinjiMesh = new THREE.InstancedMesh(this.kurinjiGeom, this.kurinjiSlopeMat, SLOPE_BLOSSOMS);
        this.slopeKurinjiMesh.frustumCulled = false;
        for (let i = 0; i < SLOPE_BLOSSOMS; i += 1) {
            const layerIdx = i % 2;
            const zSlope = layerIdx === 0 ? -9.5 : -22.5;
            const width = layerIdx === 0 ? 48 : 66;
            const baseY = layerIdx === 0 ? -6.4 : -5.2;
            const ampY = layerIdx === 0 ? 2.4 : 3.4;
            const fA = layerIdx === 0 ? 3.2 : 2.9;
            const fB = layerIdx === 0 ? 6.2 : 5.5;
            const ph = layerIdx === 0 ? 3.4 : 2.4;

            const normX = rng() * 2 - 1;
            const slopeDepthFrac = 0.04 + rng() * 0.44;
            const crestY = evaluateMunnarRidgeHeight(normX, baseY, ampY, fA, fB, ph);
            const y = crestY * (1 - slopeDepthFrac) + (-22) * slopeDepthFrac + 0.35 + (rng() - 0.5) * 0.25;
            const z = zSlope + slopeDepthFrac * (layerIdx === 0 ? 12 : 13) + 0.35;

            this.slopeAnchors.push({
                x: normX * width * 0.46,
                y,
                z,
                scale: (layerIdx === 0 ? 0.34 : 0.46) + rng() * 0.28,
                phase: rng() * Math.PI * 2,
                tiltX: -0.35 + (rng() - 0.5) * 0.55,
                tiltY: rng() * Math.PI * 2,
            });
        }
        scene.add(this.slopeKurinjiMesh);

        this.heroKurinjiMesh = new THREE.InstancedMesh(this.kurinjiGeom, this.kurinjiHeroMat, HERO_BLOSSOMS);
        this.heroKurinjiMesh.frustumCulled = false;
        this.heroKurinjiMesh.renderOrder = 20;
        scene.add(this.heroKurinjiMesh);
    }

    private buildFireflySystem(scene: THREE.Scene) {
        this.fireflyGeom = new THREE.BufferGeometry();
        this.fireflyGeom.setAttribute('position', new THREE.BufferAttribute(this.fireflyPositions, 3));
        this.fireflyGeom.setAttribute('color', new THREE.BufferAttribute(this.fireflyColors, 3));

        this.fireflyMat = new THREE.PointsMaterial({
            size: 1.05,
            map: this.fireflyTexture,
            vertexColors: true,
            transparent: true,
            opacity: 0.95,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            sizeAttenuation: true,
        });
        this.disposableGeometries.push(this.fireflyGeom);
        this.disposableMaterials.push(this.fireflyMat);

        this.fireflyPoints = new THREE.Points(this.fireflyGeom, this.fireflyMat);
        this.fireflyPoints.frustumCulled = false;
        this.fireflyPoints.renderOrder = 30;
        scene.add(this.fireflyPoints);
    }

    private build3DLyricPlane(scene: THREE.Scene) {
        this.textCanvas = document.createElement('canvas');
        this.textCanvas.width = TEXT_CANVAS_W;
        this.textCanvas.height = TEXT_CANVAS_H;
        const ctx = this.textCanvas.getContext('2d');
        if (!ctx) throw new Error('[KeralaThreeRuntime] 2D context unavailable for lyric canvas');
        this.textCtx = ctx;

        this.textTexture = new THREE.CanvasTexture(this.textCanvas);
        this.textTexture.colorSpace = THREE.SRGBColorSpace;
        this.textTexture.anisotropy = 4;

        const planeGeom = new THREE.PlaneGeometry(PLANE_WORLD_W, PLANE_WORLD_W * (TEXT_CANVAS_H / TEXT_CANVAS_W));
        this.disposableGeometries.push(planeGeom);
        this.textMat = new THREE.MeshBasicMaterial({
            map: this.textTexture,
            transparent: true,
            depthWrite: false,
            depthTest: true,
            fog: false,
            side: THREE.DoubleSide,
        });
        this.disposableMaterials.push(this.textMat);

        this.textPlane = new THREE.Mesh(planeGeom, this.textMat);
        this.textPlane.position.set(0, 1.3, 2.5);
        this.textPlane.renderOrder = 25;
        scene.add(this.textPlane);
    }

    private initHudOverlay() {
        this.hudCanvas = document.createElement('canvas');
        this.hudCanvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2';
        const ctx = this.hudCanvas.getContext('2d');
        if (!ctx) throw new Error('[KeralaThreeRuntime] 2D context unavailable for HUD canvas');
        this.hudCtx = ctx;
    }

    private install() {
        if (!this.renderer || !this.hudCanvas) return;
        const webglCanvas = this.renderer.domElement;
        webglCanvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
        this.options.host.appendChild(webglCanvas);
        this.options.host.appendChild(this.hudCanvas);

        this.resizeToHost();
        this.renderStep(0.016);

        this.resizeObserver = new ResizeObserver(() => {
            if (this.destroyed || !this.resizeToHost()) return;
            if (!this.shouldRunLoop()) this.renderOnce();
        });
        this.resizeObserver.observe(this.options.host);

        if ('fonts' in document) {
            void document.fonts.ready.then(() => {
                if (this.destroyed) return;
                this.cachedWrappedLayout = null;
                this.lastTextKey = '';
                this.lastTextActiveVisualKey = '';
                if (!this.shouldRunLoop()) this.renderOnce();
            });
        }

        if (this.shouldRunLoop()) this.startLoop();
    }

    private shouldRunLoop(): boolean {
        return !this.options.paused && !this.options.staticMode && !this.options.reducedMotion && !this.contextLost;
    }

    private startLoop() {
        if (this.rafId || this.destroyed || this.contextLost) return;
        this.lastPerfMs = performance.now();
        const tick = (now: number) => {
            if (this.destroyed || !this.shouldRunLoop()) {
                this.rafId = 0;
                return;
            }
            const dt = Math.min(0.05, Math.max(0.001, (now - this.lastPerfMs) / 1000));
            this.lastPerfMs = now;
            this.renderStep(dt);
            this.rafId = window.requestAnimationFrame(tick);
        };
        this.rafId = window.requestAnimationFrame(tick);
    }

    private stopLoop() {
        if (this.rafId) {
            window.cancelAnimationFrame(this.rafId);
            this.rafId = 0;
        }
    }

    private computePlaneFitScale(aspect: number): number {
        const dist = Math.max(8, this.camZSpring.x - 2.5);
        const visibleHalfH = dist * Math.tan((CAMERA_FOV_DEG * 0.5 * Math.PI) / 180);
        const visibleW = 2 * visibleHalfH * aspect;
        // Leave comfortable 10% side margins on narrow portrait screens, capped at 1.0
        return Math.min(1, Math.max(0.24, (visibleW * 0.9) / PLANE_WORLD_W));
    }

    private resizeToHost(): boolean {
        if (this.destroyed || !this.renderer || !this.camera || !this.textPlane || !this.hudCanvas) return false;
        const width = Math.max(this.options.host.clientWidth, 1);
        const height = Math.max(this.options.host.clientHeight, 1);
        const resolution = this.options.isPreviewMode
            ? resolveBaseResolution(window.devicePixelRatio)
            : resolveLyricPixelRatio(resolveBaseResolution(window.devicePixelRatio), this.options.renderScale);

        const resChanged = resolution !== this.renderResolution;
        if (width === this.width && height === this.height && !resChanged) return false;

        this.width = width;
        this.height = height;
        this.renderResolution = resolution;

        this.renderer.setPixelRatio(resolution);
        this.renderer.setSize(width, height, false);
        this.camera.aspect = Math.max(0.2, width / Math.max(1, height));
        this.camera.updateProjectionMatrix();

        const textScale = this.computePlaneFitScale(this.camera.aspect);
        this.textPlane.scale.setScalar(textScale * this.textScaleSpring.x);

        this.hudCanvas.width = Math.max(1, Math.round(width * resolution));
        this.hudCanvas.height = Math.max(1, Math.round(height * resolution));
        this.lastHudKey = '';
        this.lastTextKey = '';
        this.lastTextActiveVisualKey = '';
        return true;
    }

    private syncPaletteAndLights() {
        const { tuning, seeThrough, isPreviewMode } = this.options;
        const skyAlpha = seeThrough ? 0 : clamp01(tuning.sky);
        const bloomNorm = clamp01(tuning.bloom / 2);

        if (this.renderer) {
            this.renderer.setClearColor(this.colors.ridgeNearHex, seeThrough || skyAlpha <= 0.01 ? 0 : 1);
            this.renderer.toneMappingExposure = 1.0 + bloomNorm * 0.36;
        }
        if (this.skyPlane && this.skyMat) {
            this.skyPlane.visible = skyAlpha > 0.01;
            this.skyMat.opacity = skyAlpha;

            const key = `${this.colors.skyTop}|${this.colors.skyMid}|${this.colors.skyHorizon}`;
            if (key !== this.skyKey) {
                this.skyKey = key;
                const prev = this.skyTex;
                this.skyTex = paintSkyTexture(this.colors);
                this.skyMat.map = this.skyTex;
                this.skyMat.needsUpdate = true;
                prev?.dispose();
            }
        }

        if (this.fog) {
            this.fog.color.setHex(this.colors.ridgeFarHex);
            this.fog.density = clamp01(tuning.mistDensity / 2) * 0.018;
        }
        if (this.hemiLight) {
            this.hemiLight.color.setHex(this.colors.mistHex);
            this.hemiLight.groundColor.setHex(this.colors.ridgeNearHex);
        }
        this.keyLight?.color.setHex(this.colors.mistHex);
        this.rimLight?.color.setHex(this.colors.kurinjiRimHex);

        if (this.kurinjiSlopeMat) {
            this.kurinjiSlopeMat.emissive.setHex(this.colors.kurinjiHex);
            this.kurinjiSlopeMat.emissiveIntensity = 0.24 + bloomNorm * 0.22;
        }
        if (this.kurinjiHeroMat) {
            this.kurinjiHeroMat.emissive.setHex(this.colors.kurinjiRimHex);
            this.kurinjiHeroMat.emissiveIntensity = 0.34 + bloomNorm * 0.28;
        }

        const ridgePalette = [this.colors.ridgeFarHex, this.colors.ridgeMidHex, this.colors.ridgeMidHex, this.colors.ridgeNearHex];
        for (let i = 0; i < this.ridges.length; i += 1) {
            const r = this.ridges[i];
            if (!r) continue;
            r.mesh.visible = !seeThrough;
            r.contours.visible = !seeThrough && !isPreviewMode;
            r.mat.color.setHex(ridgePalette[i] ?? this.colors.ridgeMidHex);
            r.contourMat.color.setHex(this.colors.teaHighlightHex);
        }

        const wfVisible = tuning.showWaterfall && !seeThrough && !isPreviewMode;
        if (this.waterfallMesh) this.waterfallMesh.visible = wfVisible;
        if (this.waterfallSplash) this.waterfallSplash.visible = wfVisible;
        this.waterfallMat?.color.setHex(this.colors.waterfallHex);
        this.waterfallSplashMat?.color.setHex(this.colors.mistHex);
    }

    private getWordSpring(id: string): WordSpringState {
        let s = this.wordSprings.get(id);
        if (!s) {
            s = {
                scale: { x: 0.9, v: 0 },
                lift: { x: 16, v: 0 },
                tilt: { x: 0, v: 0 },
                glow: { x: 0, v: 0 },
            };
            this.wordSprings.set(id, s);
        }
        return s;
    }

    private getWrappedLayout(
        ctx: CanvasRenderingContext2D,
        line: KeralaPreparedLine,
        lineId: string,
        scaleFactor: number,
        fontFamily: string,
        weight: number,
        fontStatus: string,
    ): CachedWrappedLayout {
        const requestedBaseSize = this.options.isPreviewMode ? 112 : Math.round(88 * scaleFactor);
        const cacheKey = `${lineId}|${requestedBaseSize}|${fontFamily}|${weight}|${fontStatus}`;
        if (this.cachedWrappedLayout && this.cachedWrappedLayout.cacheKey === cacheKey) {
            return this.cachedWrappedLayout;
        }

        let baseSize = requestedBaseSize;
        const maxLineW = TEXT_CANVAS_W * 0.86;
        let rows: Array<{ items: WrappedWordItem[]; width: number }> = [];

        // Fit up to 2 passes if scaled text wraps taller than 88% of canvas height
        for (let pass = 0; pass < 2; pass += 1) {
            ctx.font = `${weight} ${baseSize}px ${fontFamily}`;
            rows = [];
            let cur: WrappedWordItem[] = [];
            let curW = 0;
            const extraSpacePx = Math.round(baseSize * 0.28);

            const pushPiece = (idx: number, tok: KeralaPreparedLine['tokens'][number], pieceText: string, addLeadSpace: boolean) => {
                const hasGap = addLeadSpace && cur.length > 0;
                const drawText = hasGap ? ` ${pieceText}` : pieceText;
                const rawW = Math.max(4, ctx.measureText(drawText).width);
                const gapPad = hasGap ? extraSpacePx : 0;
                const pw = rawW + gapPad;
                if (cur.length > 0 && curW + pw > maxLineW) {
                    rows.push({ items: cur, width: curW });
                    cur = [];
                    curW = 0;
                    const cleanW = Math.max(4, ctx.measureText(pieceText).width);
                    cur.push({ idx, text: pieceText, tok, x: 0, w: cleanW });
                    curW = cleanW;
                } else {
                    cur.push({ idx, text: drawText, tok, x: curW + gapPad * 0.5, w: rawW });
                    curW += pw;
                }
            };

            for (let tIdx = 0; tIdx < line.tokens.length; tIdx += 1) {
                const tok = line.tokens[tIdx];
                if (!tok) continue;
                const cleanW = Math.max(4, ctx.measureText(tok.text).width);
                if (cleanW > maxLineW) {
                    const glyphs = splitLyricGraphemes(tok.text);
                    let chunk = '';
                    let firstChunk = true;
                    for (const g of glyphs) {
                        const nextChunk = chunk + g;
                        if (chunk && ctx.measureText(nextChunk).width > maxLineW) {
                            pushPiece(tIdx, tok, chunk, firstChunk && tok.spaceBefore === true);
                            firstChunk = false;
                            chunk = g;
                        } else {
                            chunk = nextChunk;
                        }
                    }
                    if (chunk) pushPiece(tIdx, tok, chunk, firstChunk && tok.spaceBefore === true);
                } else {
                    pushPiece(tIdx, tok, tok.text, tok.spaceBefore === true);
                }
            }
            if (cur.length > 0) rows.push({ items: cur, width: curW });

            const totalH = rows.length * (baseSize * 1.24) + baseSize * 0.25;
            if (totalH <= TEXT_CANVAS_H * 0.88 || pass === 1) break;
            baseSize = Math.max(42, Math.floor(baseSize * ((TEXT_CANVAS_H * 0.84) / totalH)));
        }

        const built: CachedWrappedLayout = { cacheKey, baseSize, rows };
        this.cachedWrappedLayout = built;
        return built;
    }

    private drawProLyrics(timeSec: number, pulse: number, dt: number, snapSprings: boolean) {
        if (!this.textCtx || !this.textTexture || !this.textPlane) return;
        const { lyrics, showText, isPreviewMode, isDaylight, song, tuning } = this.options;
        this.textPlane.visible = showText;
        if (!showText) return;

        const active = lyrics.activeLine;
        const lineId = active ? `${active.line.startTime}:${active.line.fullText}` : 'none';
        if (lineId !== this.activeLineStamp) {
            this.activeLineStamp = lineId;
            this.wordSprings.clear();
            this.lastTextActiveVisualKey = '';
        }

        const fontFamily = resolveThemeFontStack(song.theme);
        const weight = Math.max(800, resolveThemeFontWeight(song.theme, 800));
        const fontStatus = document.fonts.status;
        const bloomNorm = clamp01(tuning.bloom / 2);

        const staticKey = [
            isPreviewMode ? 1 : 0,
            isDaylight ? 1 : 0,
            tuning.palette,
            Math.round(tuning.textMotion * 20),
            Math.round(bloomNorm * 20),
            lyrics.lyricsFontScale,
            lineId,
            lyrics.waitingLabel,
            fontStatus,
            snapSprings ? Math.round(timeSec * 30) : 'live',
        ].join('|');

        // When waiting/empty line and static key matches what's already uploaded, skip heavy 2048x680 redraw
        if (!active || active.tokens.length === 0) {
            if (staticKey === this.lastTextKey) return;
            this.lastTextKey = staticKey;
            this.lastTextActiveVisualKey = '';
            const ctx = this.textCtx;
            ctx.clearRect(0, 0, TEXT_CANVAS_W, TEXT_CANVAS_H);
            const scaleFactor = Math.max(0.72, Math.min(1.55, lyrics.lyricsFontScale));
            const baseSize = isPreviewMode ? 112 : Math.round(88 * scaleFactor);
            ctx.font = `700 ${Math.round(baseSize * 0.58)}px ${fontFamily}`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = this.colors.unlitInk;
            ctx.fillText(lyrics.waitingLabel, TEXT_CANVAS_W * 0.5, TEXT_CANVAS_H * 0.5, TEXT_CANVAS_W * 0.86);
            this.textTexture.needsUpdate = true;
            return;
        }

        const scaleFactor = Math.max(0.72, Math.min(1.55, lyrics.lyricsFontScale));
        const layout = this.getWrappedLayout(this.textCtx, active, lineId, scaleFactor, fontFamily, weight, fontStatus);
        const { baseSize, rows } = layout;
        const textMotion = snapSprings ? 0 : clamp01(tuning.textMotion / 2);

        let anySpringActive = false;
        let activeProgressSignature = '';
        for (let r = 0; r < rows.length; r += 1) {
            const row = rows[r];
            if (!row) continue;
            for (const item of row.items) {
                const { tok } = item;
                const isActive = timeSec >= tok.startTime && timeSec <= tok.endTime;
                const isPast = timeSec > tok.endTime;
                const span = Math.max(0.04, tok.endTime - tok.startTime);
                const prog = clamp01((timeSec - tok.startTime) / span);
                if (isActive) activeProgressSignature += `${item.idx}:${Math.round(prog * 120)};`;
                else if (isPast) activeProgressSignature += `${item.idx}:p;`;

                const sp = this.getWordSpring(`${r}:${item.idx}:${item.x}`);
                const targetScale = isActive ? (1 + (0.14 + pulse * 0.08) * textMotion) : (isPast ? 1.02 : 0.96);
                const targetLift = isActive ? (-12 * Math.sin(prog * Math.PI) * textMotion) : (isPast ? -2 : 4);
                const targetTilt = isActive && textMotion > 0
                    ? (Math.sin((item.idx + 1) * 1.7) * 0.032 * (1 - prog * 0.4) * textMotion)
                    : 0;
                const targetGlow = isActive ? 1 : (isPast ? 0.45 : 0);

                if (snapSprings) {
                    sp.scale.x = targetScale;
                    sp.scale.v = 0;
                    sp.lift.x = targetLift;
                    sp.lift.v = 0;
                    sp.tilt.x = targetTilt;
                    sp.tilt.v = 0;
                    sp.glow.x = targetGlow;
                    sp.glow.v = 0;
                } else {
                    stepSpring(sp.scale, targetScale, 210, 17, dt);
                    stepSpring(sp.lift, targetLift, 190, 16, dt);
                    stepSpring(sp.tilt, targetTilt, 160, 15, dt);
                    stepSpring(sp.glow, targetGlow, 170, 18, dt);
                    if (
                        Math.abs(sp.scale.v) > 2e-4 || Math.abs(targetScale - sp.scale.x) > 2e-4
                        || Math.abs(sp.lift.v) > 5e-3 || Math.abs(targetLift - sp.lift.x) > 5e-3
                        || Math.abs(sp.tilt.v) > 2e-4 || Math.abs(targetTilt - sp.tilt.x) > 2e-4
                    ) {
                        anySpringActive = true;
                    }
                }
            }
        }

        const visualKey = `${staticKey}|${activeProgressSignature}|${Math.round(pulse * 25)}`;
        if (!anySpringActive && visualKey === this.lastTextActiveVisualKey) {
            return;
        }
        this.lastTextKey = staticKey;
        this.lastTextActiveVisualKey = visualKey;

        const ctx = this.textCtx;
        ctx.clearRect(0, 0, TEXT_CANVAS_W, TEXT_CANVAS_H);
        ctx.font = `${weight} ${baseSize}px ${fontFamily}`;
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';

        const lineH = baseSize * 1.24;
        const totalH = rows.length * lineH;
        const startY = TEXT_CANVAS_H * 0.5 - totalH * 0.5 + lineH * 0.5;

        for (let r = 0; r < rows.length; r += 1) {
            const row = rows[r];
            if (!row) continue;
            const rowX = (TEXT_CANVAS_W - row.width) * 0.5;
            const rowY = startY + r * lineH;

            for (const item of row.items) {
                const { tok } = item;
                const isActive = timeSec >= tok.startTime && timeSec <= tok.endTime;
                const isPast = timeSec > tok.endTime;
                const span = Math.max(0.04, tok.endTime - tok.startTime);
                const prog = clamp01((timeSec - tok.startTime) / span);
                const sp = this.getWordSpring(`${r}:${item.idx}:${item.x}`);

                const cx = rowX + item.x + item.w * 0.5;
                const cy = rowY + sp.lift.x;

                ctx.save();
                ctx.translate(cx, cy);
                ctx.rotate(sp.tilt.x);
                ctx.scale(sp.scale.x, sp.scale.x);

                if (!isPast && !isActive) {
                    ctx.fillStyle = this.colors.unlitInk;
                    ctx.fillText(item.text, -item.w * 0.5, 0);
                } else {
                    if (isActive && textMotion > 0.05) {
                        ctx.save();
                        ctx.globalAlpha = (0.18 + bloomNorm * 0.14) * (1 - prog * 0.4);
                        ctx.scale(1.06, 1.06);
                        ctx.fillStyle = this.colors.litGlow;
                        ctx.fillText(item.text, -item.w * 0.5, 4);
                        ctx.restore();
                    }

                    ctx.strokeStyle = this.colors.litGlow;
                    ctx.globalAlpha = isActive ? Math.min(1, 0.72 + bloomNorm * 0.25 + pulse * 0.2) : (0.32 + bloomNorm * 0.16);
                    ctx.lineWidth = Math.max(4, baseSize * (isActive ? 0.12 + bloomNorm * 0.05 : 0.08));
                    ctx.strokeText(item.text, -item.w * 0.5, 0);

                    const grad = ctx.createLinearGradient(-item.w * 0.5, -baseSize * 0.45, item.w * 0.5, baseSize * 0.45);
                    grad.addColorStop(0, '#ffffff');
                    grad.addColorStop(0.55, this.colors.litCore);
                    grad.addColorStop(1, isActive ? this.colors.highlightAccentCss : this.colors.frameCss);
                    ctx.fillStyle = grad;
                    ctx.globalAlpha = isActive ? 1 : 0.92;
                    ctx.fillText(item.text, -item.w * 0.5, 0);

                    if (isActive) {
                        const trimmedLeading = item.text.startsWith(' ') ? ctx.measureText(' ').width : 0;
                        const barW = Math.max(12, (item.w - trimmedLeading) * Math.max(0.18, prog));
                        const barX = -item.w * 0.5 + trimmedLeading;
                        const barY = baseSize * 0.52;
                        ctx.fillStyle = this.colors.highlightAccentCss;
                        ctx.globalAlpha = 0.9;
                        ctx.beginPath();
                        ctx.roundRect(barX, barY, barW, Math.max(5, baseSize * 0.065), 4);
                        ctx.fill();
                    }
                }
                ctx.restore();
            }
        }
        this.textTexture.needsUpdate = true;
    }

    private drawHudOverlay() {
        if (!this.hudCanvas || !this.hudCtx) return;
        const { lyrics, isPreviewMode, isDaylight, tuning } = this.options;
        const key = [
            this.width,
            this.height,
            this.renderResolution,
            isPreviewMode ? 1 : 0,
            isDaylight ? 1 : 0,
            tuning.palette,
            tuning.mountainFrame ? 1 : 0,
            this.colors.frameCss,
            lyrics.songTitle,
            lyrics.songArtist,
        ].join('|');
        if (key === this.lastHudKey) return;
        this.lastHudKey = key;

        const ctx = this.hudCtx;
        const res = this.renderResolution;
        const w = this.width;
        const h = this.height;
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, this.hudCanvas.width, this.hudCanvas.height);
        ctx.setTransform(res, 0, 0, res, 0, 0);

        if (tuning.mountainFrame && !isPreviewMode) {
            const pad = Math.max(10, Math.round(Math.min(w, h) * 0.02));
            const innerPad = pad + 5;
            ctx.strokeStyle = this.colors.frameCss;
            ctx.globalAlpha = 0.52;
            ctx.lineWidth = 1.6;
            ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
            ctx.globalAlpha = 0.22;
            ctx.lineWidth = 1;
            ctx.strokeRect(innerPad, innerPad, w - innerPad * 2, h - innerPad * 2);
            ctx.globalAlpha = 1;
        }

        if (!isPreviewMode && (lyrics.songTitle || lyrics.songArtist)) {
            const padX = Math.max(74, w * 0.055);
            const padY = Math.max(22, h * 0.045);
            const hudSize = Math.max(10, Math.min(13, Math.round(h * 0.017)));
            const badge = 'KERALA // MUNNAR · NEELAKURINJI 3D';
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
        ctx.restore();
    }

    private renderStep(dt: number) {
        if (this.destroyed || this.contextLost || this.width === 0) return;
        if (!this.renderer || !this.scene || !this.camera || !this.textPlane || !this.slopeKurinjiMesh || !this.heroKurinjiMesh || !this.fireflyPoints || !this.fireflyGeom || !this.fireflyMat) {
            return;
        }

        const safeDt = Number.isFinite(dt) ? Math.min(0.05, Math.max(0.001, dt)) : 0.016;
        const rawTime = this.options.currentTime.get();
        const timeSec = Number.isFinite(rawTime) ? rawTime : 0;
        const frozen = this.options.staticMode || this.options.reducedMotion;
        const snapMotion = frozen || this.options.paused;

        const rawPower = this.options.audioPower.get();
        const rawBass = this.options.audioBands.bass.get();
        if (Number.isFinite(rawPower) && rawPower > 1 || Number.isFinite(rawBass) && rawBass > 1) {
            this.byteScaleAudio = true;
        }
        const power = snapMotion ? 0 : normalizeKeralaAudio(Number.isFinite(rawPower) ? rawPower : 0, this.byteScaleAudio);
        const bass = snapMotion ? 0 : normalizeKeralaAudio(Number.isFinite(rawBass) ? rawBass : 0, this.byteScaleAudio);
        const pulse = snapMotion ? 0 : clamp01(power * 0.6 + bass * 0.6);

        const breeze = clamp01(this.options.tuning.breezeSway / 2);
        const bloomNorm = clamp01(this.options.tuning.bloom / 2);
        const animTime = frozen ? 1.4 : timeSec;

        this.syncPaletteAndLights();

        const targetCamX = frozen ? 0 : Math.sin(animTime * 0.28) * (1.8 + breeze * 1.4);
        const targetCamY = frozen ? 2.2 : (2.2 + Math.cos(animTime * 0.22) * 0.75 + bass * 0.45);
        const targetCamZ = frozen ? 22 : (22 - bass * 1.35 * (0.5 + breeze));
        if (!snapMotion) {
            stepSpring(this.camXSpring, targetCamX, 18, 6.5, safeDt);
            stepSpring(this.camYSpring, targetCamY, 20, 7, safeDt);
            stepSpring(this.camZSpring, targetCamZ, 28, 8.5, safeDt);
        } else {
            this.camXSpring.x = targetCamX;
            this.camXSpring.v = 0;
            this.camYSpring.x = targetCamY;
            this.camYSpring.v = 0;
            this.camZSpring.x = targetCamZ;
            this.camZSpring.v = 0;
        }
        this.camera.position.set(this.camXSpring.x, this.camYSpring.x, this.camZSpring.x);
        this.camera.lookAt(this.camXSpring.x * 0.25, 1.1, -12);

        const textMotion = frozen ? 0 : clamp01(this.options.tuning.textMotion / 2);
        const targetTiltY = (Math.sin(animTime * 0.55) * 0.08 + this.camXSpring.x * 0.014) * textMotion;
        const targetTiltX = (Math.cos(animTime * 0.42) * 0.045 - bass * 0.05) * textMotion;
        const targetTextScale = 1 + bass * 0.055 * textMotion;
        if (!snapMotion) {
            stepSpring(this.textTiltYSpring, targetTiltY, 26, 7.5, safeDt);
            stepSpring(this.textTiltXSpring, targetTiltX, 26, 7.5, safeDt);
            stepSpring(this.textScaleSpring, targetTextScale, 65, 11, safeDt);
        } else {
            this.textTiltYSpring.x = frozen ? 0 : targetTiltY;
            this.textTiltYSpring.v = 0;
            this.textTiltXSpring.x = frozen ? 0 : targetTiltX;
            this.textTiltXSpring.v = 0;
            this.textScaleSpring.x = 1;
            this.textScaleSpring.v = 0;
        }
        this.textPlane.rotation.set(this.textTiltXSpring.x, this.textTiltYSpring.x, 0);
        const basePlaneScale = this.computePlaneFitScale(this.camera.aspect);
        this.textPlane.scale.setScalar(basePlaneScale * this.textScaleSpring.x);
        this.textPlane.position.set(-this.camXSpring.x * 0.14, 1.35 + bass * 0.22 * textMotion, 2.5 + bass * 0.65 * textMotion);

        const mistScale = clamp01(this.options.tuning.mistDensity / 2);
        for (const sheet of this.fogSheets) {
            sheet.mesh.visible = !this.options.seeThrough && mistScale > 0.01;
            if (!sheet.mesh.visible) continue;
            const span = 56;
            const wrapped = ((((sheet.baseX + animTime * sheet.speed) % span) + span) % span) - span * 0.5;
            sheet.mesh.position.x = wrapped;
            sheet.mesh.position.y = sheet.baseY + Math.sin(animTime * 0.38 + sheet.phase) * 0.55;
            const mat = sheet.mesh.material as THREE.MeshBasicMaterial;
            mat.color.setHex(this.colors.mistHex);
            mat.opacity = sheet.baseOpacity * mistScale * (0.88 + bloomNorm * 0.2 + bass * 0.35);
        }
        if (this.waterfallMesh?.visible && this.waterfallMat && this.waterfallSplashMat && this.waterfallSplash) {
            this.waterfallMat.opacity = 0.32 + bloomNorm * 0.16 + bass * 0.24 + Math.sin(animTime * 3.5) * 0.06;
            this.waterfallSplashMat.opacity = 0.36 + bloomNorm * 0.16 + bass * 0.28;
            this.waterfallSplash.scale.set(1 + bass * 0.22, 1 + Math.sin(animTime * 2) * 0.08, 1);
        }

        const fireflyScale = clamp01(this.options.tuning.fireflyAmount / 2);
        this.slopeKurinjiMesh.visible = !this.options.seeThrough && fireflyScale > 0.02;
        this.heroKurinjiMesh.visible = fireflyScale > 0.02;
        if (!snapMotion) {
            stepKurinjiSwarm(this.heroKurinjiSwarm, animTime, safeDt, breeze, bass);
            stepFireflies(this.fireflySwarm, animTime, safeDt, breeze, bass);
        }

        if (this.slopeKurinjiMesh.visible) {
            for (let i = 0; i < this.slopeAnchors.length; i += 1) {
                const a = this.slopeAnchors[i];
                if (!a) continue;
                const sway = Math.sin(animTime * 1.4 + a.phase) * (0.14 + breeze * 0.22 + bass * 0.18);
                this.dummyObj.position.set(a.x, a.y + Math.sin(animTime * 0.8 + a.phase) * 0.06, a.z);
                this.dummyObj.rotation.set(a.tiltX + sway, a.tiltY + sway * 0.5, sway * 0.8);
                this.dummyObj.scale.setScalar(a.scale * (0.75 + fireflyScale * 0.45));
                this.dummyObj.updateMatrix();
                this.slopeKurinjiMesh.setMatrixAt(i, this.dummyObj.matrix);
            }
            this.slopeKurinjiMesh.instanceMatrix.needsUpdate = true;
        }

        if (this.heroKurinjiMesh.visible) {
            for (let i = 0; i < this.heroKurinjiSwarm.length; i += 1) {
                const k = this.heroKurinjiSwarm[i];
                if (!k) continue;
                this.dummyObj.position.set(k.x, k.y, k.z);
                this.dummyObj.rotation.set(k.rx, k.ry, k.rz);
                this.dummyObj.scale.setScalar(k.scale * (0.55 + fireflyScale * 0.65));
                this.dummyObj.updateMatrix();
                this.heroKurinjiMesh.setMatrixAt(i, this.dummyObj.matrix);
            }
            this.heroKurinjiMesh.instanceMatrix.needsUpdate = true;
        }

        this.fireflyPoints.visible = fireflyScale > 0.01;
        if (this.fireflyPoints.visible) {
            const activeCount = Math.max(12, Math.floor(MAX_FIREFLIES * clamp01(0.25 + fireflyScale * 0.75)));
            this.fireflyGeom.setDrawRange(0, activeCount);
            this.fireflyMat.size = (this.options.isPreviewMode ? 0.75 : 1.05) * (0.85 + bloomNorm * 0.3) + bass * 0.38;
            for (let i = 0; i < activeCount; i += 1) {
                const b = this.fireflySwarm[i];
                if (!b) continue;
                this.fireflyPositions[i * 3] = b.x;
                this.fireflyPositions[i * 3 + 1] = b.y;
                this.fireflyPositions[i * 3 + 2] = b.z;
                const glow = 0.42 + 0.58 * (0.5 + 0.5 * Math.sin(animTime * 3.1 + b.phase)) + bass * 0.3;
                const hex = this.colors.fireflyHexes[b.colorSlot % this.colors.fireflyHexes.length] ?? 0xfde68a;
                this.tmpColor.setHex(hex).multiplyScalar(clamp01(glow * (0.45 + fireflyScale * 0.55) * (0.82 + bloomNorm * 0.36)));
                this.fireflyColors[i * 3] = this.tmpColor.r;
                this.fireflyColors[i * 3 + 1] = this.tmpColor.g;
                this.fireflyColors[i * 3 + 2] = this.tmpColor.b;
            }
            (this.fireflyGeom.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
            (this.fireflyGeom.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
        }

        this.drawProLyrics(timeSec, pulse, safeDt, snapMotion);
        this.drawHudOverlay();
        this.renderer.render(this.scene, this.camera);
    }

    renderOnce() {
        if (this.destroyed || this.contextLost || this.width === 0 || !this.renderer?.domElement.isConnected) return;
        this.renderStep(0.016);
    }

    swapSong(song: KeralaSongContext): Promise<boolean> {
        if (this.destroyed) return Promise.resolve(false);
        this.options.song = song;
        this.colors = resolveKeralaColors(this.options.tuning.palette, song.theme, this.options.isDaylight);
        this.fireflySwarm = createFireflySwarm(song.seed, MAX_FIREFLIES);
        this.heroKurinjiSwarm = createKurinjiHeroSwarm(song.seed, HERO_BLOSSOMS);
        this.wordSprings.clear();
        this.cachedWrappedLayout = null;
        this.lastHudKey = '';
        this.lastTextKey = '';
        this.lastTextActiveVisualKey = '';
        if (!this.shouldRunLoop()) this.renderOnce();
        return Promise.resolve(true);
    }

    setLyrics(lyrics: KeralaLyricsFrame) {
        if (this.destroyed || this.options.lyrics === lyrics) return;
        this.options.lyrics = lyrics;
        this.lastHudKey = '';
        this.lastTextKey = '';
        this.lastTextActiveVisualKey = '';
        if (!this.shouldRunLoop()) this.renderOnce();
    }

    setTuning(tuning: KeralaTuning) {
        if (this.destroyed || this.options.tuning === tuning) return;
        this.options.tuning = tuning;
        this.colors = resolveKeralaColors(tuning.palette, this.options.song.theme, this.options.isDaylight);
        this.lastHudKey = '';
        this.lastTextKey = '';
        this.lastTextActiveVisualKey = '';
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
        const anyChanged =
            this.options.isDaylight !== flags.isDaylight
            || this.options.showText !== flags.showText
            || this.options.seeThrough !== flags.seeThrough
            || this.options.staticMode !== flags.staticMode
            || this.options.reducedMotion !== flags.reducedMotion
            || this.options.paused !== flags.paused;
        if (!anyChanged) return;

        const wasRunning = this.shouldRunLoop();
        const themeChanged = this.options.isDaylight !== flags.isDaylight;
        Object.assign(this.options, flags);
        if (themeChanged) {
            this.colors = resolveKeralaColors(this.options.tuning.palette, this.options.song.theme, flags.isDaylight);
            this.lastHudKey = '';
        }
        this.lastTextKey = '';
        this.lastTextActiveVisualKey = '';

        const nowRunning = this.shouldRunLoop();
        if (wasRunning && !nowRunning) {
            this.stopLoop();
            this.renderOnce();
        } else if (!wasRunning && nowRunning) {
            this.startLoop();
        } else if (!nowRunning) {
            this.renderOnce();
        }
    }

    destroy() {
        if (this.destroyed) return;
        this.destroyed = true;
        this.stopLoop();
        this.resizeObserver?.disconnect();
        this.resizeObserver = null;
        this.wordSprings.clear();
        this.cachedWrappedLayout = null;

        this.skyTex?.dispose();
        this.skyTex = null;
        this.fogTexture?.dispose();
        this.fogTexture = null;
        this.fireflyTexture?.dispose();
        this.fireflyTexture = null;
        this.textTexture?.dispose();
        this.textTexture = null;
        this.slopeKurinjiMesh?.dispose();
        this.slopeKurinjiMesh = null;
        this.heroKurinjiMesh?.dispose();
        this.heroKurinjiMesh = null;

        for (const g of this.disposableGeometries) g.dispose();
        for (const m of this.disposableMaterials) m.dispose();
        this.disposableGeometries = [];
        this.disposableMaterials = [];

        if (this.renderer) {
            this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLostBound);
            this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestoredBound);
            if (!this.contextLost) {
                try {
                    this.renderer.forceContextLoss();
                } catch {
                    // Ignore context loss errors if already released
                }
            }
            this.renderer.dispose();
            this.renderer.domElement.remove();
            this.renderer = null;
        }
        this.hudCanvas?.remove();
        this.hudCanvas = null;
        this.hudCtx = null;
        this.textCanvas = null;
        this.textCtx = null;
    }
}
