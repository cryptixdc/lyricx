import type { MotionValue } from 'framer-motion';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { AudioBands, Line, LyricRenderScale, Theme } from '../../../types';
import { resolveThemeFontStack } from '../../../utils/fontStacks';
import { resolveLyricPixelRatio } from '../../../utils/lyricRenderQuality';
import { resolveKeralaColors, type KeralaResolvedColors } from './keralaPalette';
import {
    createFireflySwarm,
    createKurinjiHeroSwarm,
    createShootingStars,
    stepFireflies,
    stepKurinjiSwarm,
    stepShootingStars,
    stepSpring,
    type FireflyPhysicsBody,
    type KurinjiHeroBody,
    type ShootingLineStarBody,
    type SpringValue,
} from './keralaPhysics';
import {
    createKeralaRng,
    normalizeKeralaAudio,
    type KeralaPreparedLine,
} from './keralaSceneModel';
import {
    buildMunnarRidgeGeometry,
    buildWaterfallCascadeGeometry,
    createFireflyGlowTexture,
    createLightFogTexture,
    createLineStarTexture,
    createNeelakurinjiFlowerGeometry,
    createVolumetricRayTexture,
    createWaterfallFlowTexture,
    createWireStarGeometry,
    evaluateMunnarRidgeHeight,
} from './keralaThreeGeometry';
import {
    createConstellationRigForLine,
    updateConstellationRigFrame,
    type ConstellationRig,
} from './keralaWord3DBuilder';
import type { KeralaTuning } from './types';

// src/components/visualizer/kerala/createKeralaThreeRuntime.ts
// Three.js WebGL + EffectComposer UnrealBloom 3D Kerala Munnar runtime: layered Western Ghats hills,
// multi-layer 3D sculpted Neelakurinji blossoms, volumetric god-rays & light fog, 240 physics fireflies,
// Verci-style 3D shooting Line Stars, curved waterfall cascade, and 6-DOF per-word 3D Constellation lyrics.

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
    onContextRestored?: () => void;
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

interface RayBeamSpec {
    mesh: THREE.Mesh;
    baseX: number;
    baseRotZ: number;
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

const MAX_FIREFLIES = 280;
const SLOPE_BLOSSOMS = 460;
const HERO_BLOSSOMS = 112;
const SKY_STARS = 160;
const SHOOTING_STARS = 12;
const CAMERA_FOV_DEG = 46;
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
    private composer: EffectComposer | null = null;
    private renderPass: RenderPass | null = null;
    private bloomPass: UnrealBloomPass | null = null;
    private outputPass: OutputPass | null = null;
    private accentColor = new THREE.Color(0xfde68a);
    private paletteDirty = true;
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

    private skyStarsGeom: THREE.BufferGeometry | null = null;
    private skyStarsMat: THREE.PointsMaterial | null = null;
    private skyStarsPoints: THREE.Points | null = null;
    private shootingStarSwarm: ShootingLineStarBody[] = [];
    private shootingPositions = new Float32Array(SHOOTING_STARS * 6);
    private shootingColors = new Float32Array(SHOOTING_STARS * 6);
    private shootingGeom: THREE.BufferGeometry | null = null;
    private shootingMat: THREE.LineBasicMaterial | null = null;
    private shootingLines: THREE.LineSegments | null = null;

    private ridges: RidgeLayer[] = [];
    private waterfallMesh: THREE.Mesh | null = null;
    private waterfallMat: THREE.MeshBasicMaterial | null = null;
    private waterfallFlowTex: THREE.CanvasTexture | null = null;
    private waterfallSplash: THREE.Mesh | null = null;
    private waterfallSplashMat: THREE.MeshBasicMaterial | null = null;

    private fogTexture: THREE.CanvasTexture | null = null;
    private rayTexture: THREE.CanvasTexture | null = null;
    private fireflyTexture: THREE.CanvasTexture | null = null;
    private lineStarTexture: THREE.CanvasTexture | null = null;
    private wireStarGeom: THREE.BufferGeometry | null = null;
    private fogSheets: FogSheetSpec[] = [];
    private rayBeams: RayBeamSpec[] = [];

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

    // Per-word 3D Constellation Line-Star system + waiting emblem fallback
    private measureCanvas: HTMLCanvasElement | null = null;
    private measureCtx: CanvasRenderingContext2D | null = null;
    private lyricGroup: THREE.Group | null = null;
    private constellationRig: ConstellationRig | null = null;
    private constellationStamp = '';

    private waitCanvas: HTMLCanvasElement | null = null;
    private waitCtx: CanvasRenderingContext2D | null = null;
    private waitTex: THREE.CanvasTexture | null = null;
    private waitPlane: THREE.Mesh | null = null;
    private waitKey = '';

    private hudCanvas: HTMLCanvasElement | null = null;
    private hudCtx: CanvasRenderingContext2D | null = null;
    private lastHudKey = '';

    private camXSpring: SpringValue = { x: 0, v: 0 };
    private camYSpring: SpringValue = { x: 2.1, v: 0 };
    private camZSpring: SpringValue = { x: 22.5, v: 0 };
    private lyricBankYSpring: SpringValue = { x: 0, v: 0 };
    private lyricBankXSpring: SpringValue = { x: 0, v: 0 };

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
        this.options.onContextRestored?.();
    };

    private constructor(private readonly options: KeralaRuntimeOptions) {
        this.colors = resolveKeralaColors(options.tuning.palette, options.song.theme, options.isDaylight);
        this.fireflySwarm = createFireflySwarm(options.song.seed, MAX_FIREFLIES);
        this.heroKurinjiSwarm = createKurinjiHeroSwarm(options.song.seed, HERO_BLOSSOMS);
        this.shootingStarSwarm = createShootingStars(options.song.seed, SHOOTING_STARS);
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
        this.fog = new THREE.FogExp2(this.colors.ridgeFarHex, 0.012);
        scene.fog = this.fog;

        this.camera = new THREE.PerspectiveCamera(CAMERA_FOV_DEG, width / Math.max(1, height), 0.1, 175);
        this.camera.position.set(0, 2.1, 22.5);
        this.camera.lookAt(0, 1.2, -12);

        this.hemiLight = new THREE.HemisphereLight(this.colors.mistHex, this.colors.ridgeNearHex, 1.15);
        this.keyLight = new THREE.DirectionalLight(this.colors.mistHex, 1.5);
        this.keyLight.position.set(-14, 18, 12);
        this.rimLight = new THREE.DirectionalLight(this.colors.kurinjiRimHex, 1.55);
        this.rimLight.position.set(16, 12, -32);
        scene.add(this.hemiLight, this.keyLight, this.rimLight);

        this.fogTexture = createLightFogTexture();
        this.rayTexture = createVolumetricRayTexture();
        this.fireflyTexture = createFireflyGlowTexture();
        this.lineStarTexture = createLineStarTexture();
        this.waterfallFlowTex = createWaterfallFlowTexture();
        this.wireStarGeom = createWireStarGeometry(1);
        this.disposableGeometries.push(this.wireStarGeom);

        this.buildSkyAndLineStars(scene);
        this.buildMountainRidgesAndWaterfall(scene);
        this.buildVolumetricGodRaysAndFog(scene);
        this.buildNeelakurinjiBlossoms(scene);
        this.buildFireflySystem(scene);
        this.buildLyricConstellationHost(scene);
        this.initHudOverlay();

        // Multi-pass EffectComposer + UnrealBloomPass for radiant optical Line Stars, fireflies & typography
        try {
            const composer = new EffectComposer(renderer);
            const renderPass = new RenderPass(scene, this.camera);
            const bloomPass = new UnrealBloomPass(new THREE.Vector2(Math.round(width * resolution), Math.round(height * resolution)), 0.34, 0.48, 0.72);
            const outputPass = new OutputPass();
            composer.addPass(renderPass);
            composer.addPass(bloomPass);
            composer.addPass(outputPass);
            composer.setPixelRatio(resolution);
            composer.setSize(width, height);
            this.composer = composer;
            this.renderPass = renderPass;
            this.bloomPass = bloomPass;
            this.outputPass = outputPass;
        } catch (err) {
            console.warn('[KeralaThreeRuntime] Bloom composer unavailable, falling back to direct render', err);
            this.composer = null;
            this.renderPass = null;
            this.bloomPass = null;
            this.outputPass = null;
        }
    }

    private buildSkyAndLineStars(scene: THREE.Scene) {
        const skyGeom = new THREE.PlaneGeometry(300, 160);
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
        this.skyPlane.position.set(0, 14, -98);
        this.skyPlane.renderOrder = -12;
        scene.add(this.skyPlane);

        // Sparkling alpine Line-Stars dotted in upper Western Ghats twilight
        const rng = createKeralaRng(`${this.options.song.seed}:sky-stars`);
        const starPos = new Float32Array(SKY_STARS * 3);
        const starCol = new Float32Array(SKY_STARS * 3);
        for (let i = 0; i < SKY_STARS; i += 1) {
            starPos[i * 3] = (rng() - 0.5) * 140;
            starPos[i * 3 + 1] = 2 + rng() * 38;
            starPos[i * 3 + 2] = -78 + rng() * 25;
            const c = i % 3 === 0 ? 0xfef08a : (i % 3 === 1 ? 0xc4b5fd : 0xd1fae5);
            this.tmpColor.setHex(c);
            starCol[i * 3] = this.tmpColor.r;
            starCol[i * 3 + 1] = this.tmpColor.g;
            starCol[i * 3 + 2] = this.tmpColor.b;
        }
        this.skyStarsGeom = new THREE.BufferGeometry();
        this.skyStarsGeom.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
        this.skyStarsGeom.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
        this.skyStarsMat = new THREE.PointsMaterial({
            size: 1.65,
            map: this.lineStarTexture,
            vertexColors: true,
            transparent: true,
            opacity: 0.78,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            fog: false,
        });
        this.skyStarsPoints = new THREE.Points(this.skyStarsGeom, this.skyStarsMat);
        this.skyStarsPoints.renderOrder = -8;
        this.skyStarsPoints.frustumCulled = false;
        this.disposableGeometries.push(this.skyStarsGeom);
        this.disposableMaterials.push(this.skyStarsMat);
        scene.add(this.skyStarsPoints);

        // Diagonal Verci-inspired sky shooting line-stars streaking above ridges
        this.shootingGeom = new THREE.BufferGeometry();
        this.shootingGeom.setAttribute('position', new THREE.BufferAttribute(this.shootingPositions, 3));
        this.shootingGeom.setAttribute('color', new THREE.BufferAttribute(this.shootingColors, 3));
        this.shootingMat = new THREE.LineBasicMaterial({
            vertexColors: true,
            transparent: true,
            opacity: 0.88,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            fog: false,
        });
        this.shootingLines = new THREE.LineSegments(this.shootingGeom, this.shootingMat);
        this.shootingLines.frustumCulled = false;
        this.shootingLines.renderOrder = -6;
        this.disposableGeometries.push(this.shootingGeom);
        this.disposableMaterials.push(this.shootingMat);
        scene.add(this.shootingLines);
    }

    private buildMountainRidgesAndWaterfall(scene: THREE.Scene) {
        const ridgeSpecs = [
            { z: -64, width: 156, depth: 22, baseY: -3.4, bottomY: -36, ampY: 5.8, fA: 2.2, fB: 4.1, phase: 0.4, rows: 3, color: this.colors.ridgeFarHex },
            { z: -42, width: 132, depth: 18, baseY: -4.4, bottomY: -36, ampY: 4.5, fA: 2.6, fB: 4.8, phase: 1.5, rows: 4, color: this.colors.ridgeMidHex },
            { z: -24, width: 108, depth: 15, baseY: -5.4, bottomY: -36, ampY: 3.4, fA: 2.9, fB: 5.5, phase: 2.4, rows: 5, color: this.colors.ridgeMidHex },
            { z: -10, width: 92, depth: 15, baseY: -6.5, bottomY: -36, ampY: 2.4, fA: 3.2, fB: 6.2, phase: 3.4, rows: 4, color: this.colors.ridgeNearHex },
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
                roughness: 0.86,
                metalness: 0.06,
            });
            const mesh = new THREE.Mesh(terrain, mat);
            mesh.position.set(0, 0, spec.z);

            const contourMat = new THREE.LineBasicMaterial({
                color: this.colors.teaHighlightHex,
                transparent: true,
                opacity: 0.34,
            });
            const lineSeg = new THREE.LineSegments(contours, contourMat);
            lineSeg.position.set(0, 0, spec.z);

            this.disposableGeometries.push(terrain, contours);
            this.disposableMaterials.push(mat, contourMat);
            scene.add(mesh, lineSeg);
            this.ridges.push({ mesh, contours: lineSeg, mat, contourMat, baseZ: spec.z });
        }

        // Sculpted curved Attukad cliff waterfall ribbon with animated vertical water-streak texture
        const wfGeom = buildWaterfallCascadeGeometry();
        this.disposableGeometries.push(wfGeom);
        this.waterfallMat = new THREE.MeshBasicMaterial({
            map: this.waterfallFlowTex,
            color: this.colors.waterfallHex,
            transparent: true,
            opacity: 0.62,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
        });
        this.disposableMaterials.push(this.waterfallMat);
        this.waterfallMesh = new THREE.Mesh(wfGeom, this.waterfallMat);
        this.waterfallMesh.position.set(-24, -4.6, -50);
        this.waterfallMesh.frustumCulled = false;

        const splashGeom = new THREE.PlaneGeometry(18, 7.5);
        this.disposableGeometries.push(splashGeom);
        this.waterfallSplashMat = new THREE.MeshBasicMaterial({
            map: this.fogTexture,
            color: this.colors.mistHex,
            transparent: true,
            opacity: 0.68,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        this.disposableMaterials.push(this.waterfallSplashMat);
        this.waterfallSplash = new THREE.Mesh(splashGeom, this.waterfallSplashMat);
        this.waterfallSplash.position.set(-23.5, -10.2, -47);
        this.waterfallSplash.frustumCulled = false;
        scene.add(this.waterfallMesh, this.waterfallSplash);
    }

    private buildVolumetricGodRaysAndFog(scene: THREE.Scene) {
        // 5 Diagonal Volumetric Crepuscular Light Rays pouring across Munnar peaks & mist
        const rayGeom = new THREE.PlaneGeometry(14, 48);
        this.disposableGeometries.push(rayGeom);
        const raySpecs = [
            { x: -22, y: 8, z: -46, rotZ: -0.34, op: 0.24, phase: 0.2 },
            { x: -8, y: 10, z: -34, rotZ: -0.28, op: 0.22, phase: 1.4 },
            { x: 9, y: 9, z: -28, rotZ: -0.32, op: 0.24, phase: 2.5 },
            { x: 22, y: 8, z: -38, rotZ: -0.36, op: 0.2, phase: 3.7 },
            { x: 0, y: 11, z: -18, rotZ: -0.24, op: 0.16, phase: 4.9 },
        ];
        for (const r of raySpecs) {
            const mat = new THREE.MeshBasicMaterial({
                map: this.rayTexture,
                color: this.colors.mistHex,
                transparent: true,
                opacity: r.op,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
                fog: false,
                side: THREE.DoubleSide,
            });
            this.disposableMaterials.push(mat);
            const mesh = new THREE.Mesh(rayGeom, mat);
            mesh.position.set(r.x, r.y, r.z);
            mesh.rotation.z = r.rotZ;
            mesh.frustumCulled = false;
            mesh.renderOrder = 4;
            scene.add(mesh);
            this.rayBeams.push({ mesh, baseX: r.x, baseRotZ: r.rotZ, baseOpacity: r.op, phase: r.phase });
        }

        // 10 Drifting Volumetric Light Fog Billows spanning background to foreground air
        const fogGeom = new THREE.PlaneGeometry(46, 13.5);
        this.disposableGeometries.push(fogGeom);
        const fogSpecs = [
            { x: -18, y: -1.8, z: -50, speed: 0.45, op: 0.34, phase: 0.3 },
            { x: 16, y: 0.5, z: -38, speed: -0.36, op: 0.3, phase: 1.5 },
            { x: -8, y: -2.8, z: -24, speed: 0.32, op: 0.32, phase: 2.7 },
            { x: 18, y: -2.1, z: -16, speed: -0.28, op: 0.28, phase: 3.9 },
            { x: -20, y: 1.4, z: -10, speed: 0.24, op: 0.2, phase: 4.8 },
            { x: 6, y: -3.6, z: -5, speed: 0.4, op: 0.26, phase: 5.5 },
            { x: -4, y: -2.4, z: 3.8, speed: -0.2, op: 0.14, phase: 0.9 },
            { x: 12, y: -3.4, z: 5.8, speed: 0.26, op: 0.14, phase: 2.1 },
            { x: -14, y: -3.6, z: 6.8, speed: -0.22, op: 0.13, phase: 3.3 },
            { x: 2, y: 2.4, z: -28, speed: 0.34, op: 0.22, phase: 4.4 },
        ];

        for (const s of fogSpecs) {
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
            mesh.renderOrder = s.z > 2 ? 27 : 6;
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
            roughness: 0.32,
            metalness: 0.1,
            emissive: new THREE.Color(this.colors.kurinjiHex),
            emissiveIntensity: 0.38,
            side: THREE.DoubleSide,
        });
        this.kurinjiHeroMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.22,
            metalness: 0.14,
            emissive: new THREE.Color(this.colors.kurinjiRimHex),
            emissiveIntensity: 0.56,
            side: THREE.DoubleSide,
        });
        this.disposableMaterials.push(this.kurinjiSlopeMat, this.kurinjiHeroMat);

        // 320 Lush sculpted 3D Neelakurinji flower clusters aligned cleanly with terrain ridge geometry
        const rng = createKeralaRng(`${this.options.song.seed}:slope-kurinji-v2`);
        this.slopeKurinjiMesh = new THREE.InstancedMesh(this.kurinjiGeom, this.kurinjiSlopeMat, SLOPE_BLOSSOMS);
        this.slopeKurinjiMesh.frustumCulled = false;
        for (let i = 0; i < SLOPE_BLOSSOMS; i += 1) {
            const layerIdx = i % 3;
            const zSlope = layerIdx === 0 ? -10 : (layerIdx === 1 ? -24 : -42);
            const width = layerIdx === 0 ? 92 : (layerIdx === 1 ? 108 : 132);
            const depthSpan = layerIdx === 0 ? 15 : (layerIdx === 1 ? 15 : 18);
            const baseY = layerIdx === 0 ? -6.5 : (layerIdx === 1 ? -5.4 : -4.4);
            const ampY = layerIdx === 0 ? 2.4 : (layerIdx === 1 ? 3.4 : 4.5);
            const fA = layerIdx === 0 ? 3.2 : (layerIdx === 1 ? 2.9 : 2.6);
            const fB = layerIdx === 0 ? 6.2 : (layerIdx === 1 ? 5.5 : 4.8);
            const ph = layerIdx === 0 ? 3.4 : (layerIdx === 1 ? 2.4 : 1.5);

            const normX = (rng() * 2 - 1) * 0.56;
            const slopeDepthFrac = 0.02 + rng() * 0.24;
            const crestY = evaluateMunnarRidgeHeight(normX, baseY, ampY, fA, fB, ph);
            const y = crestY * (1 - slopeDepthFrac) + (-36) * slopeDepthFrac + 0.34 + (rng() - 0.5) * 0.18;
            const z = zSlope + slopeDepthFrac * depthSpan + 0.35;

            this.slopeAnchors.push({
                x: normX * width * 0.5,
                y,
                z,
                scale: (layerIdx === 0 ? 0.36 : 0.48) + rng() * 0.34,
                phase: rng() * Math.PI * 2,
                tiltX: -0.45 + (rng() - 0.5) * 0.55,
                tiltY: rng() * Math.PI * 2,
            });
        }
        scene.add(this.slopeKurinjiMesh);

        // 76 Free-tumbling hero + foreground bokeh 3D Neelakurinji blooms swirling past the 3D lyrics
        this.heroKurinjiMesh = new THREE.InstancedMesh(this.kurinjiGeom, this.kurinjiHeroMat, HERO_BLOSSOMS);
        this.heroKurinjiMesh.frustumCulled = false;
        this.heroKurinjiMesh.renderOrder = 22;
        scene.add(this.heroKurinjiMesh);
    }

    private buildFireflySystem(scene: THREE.Scene) {
        this.fireflyGeom = new THREE.BufferGeometry();
        this.fireflyGeom.setAttribute('position', new THREE.BufferAttribute(this.fireflyPositions, 3));
        this.fireflyGeom.setAttribute('color', new THREE.BufferAttribute(this.fireflyColors, 3));

        this.fireflyMat = new THREE.PointsMaterial({
            size: 1.25,
            map: this.fireflyTexture,
            vertexColors: true,
            transparent: true,
            opacity: 0.98,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            sizeAttenuation: true,
        });
        this.disposableGeometries.push(this.fireflyGeom);
        this.disposableMaterials.push(this.fireflyMat);

        this.fireflyPoints = new THREE.Points(this.fireflyGeom, this.fireflyMat);
        this.fireflyPoints.frustumCulled = false;
        this.fireflyPoints.renderOrder = 32;
        scene.add(this.fireflyPoints);
    }

    private buildLyricConstellationHost(scene: THREE.Scene) {
        this.measureCanvas = document.createElement('canvas');
        this.measureCanvas.width = 16;
        this.measureCanvas.height = 16;
        const mCtx = this.measureCanvas.getContext('2d');
        if (!mCtx) throw new Error('[KeralaThreeRuntime] 2D context unavailable for typography measure');
        this.measureCtx = mCtx;

        this.lyricGroup = new THREE.Group();
        scene.add(this.lyricGroup);

        // Clean centered constellation emblem when song is in instrumental / intro wait state
        this.waitCanvas = document.createElement('canvas');
        this.waitCanvas.width = 1400;
        this.waitCanvas.height = 240;
        const wCtx = this.waitCanvas.getContext('2d');
        if (!wCtx) throw new Error('[KeralaThreeRuntime] 2D context unavailable for waiting label');
        this.waitCtx = wCtx;
        this.waitTex = new THREE.CanvasTexture(this.waitCanvas);
        this.waitTex.colorSpace = THREE.SRGBColorSpace;
        const waitGeom = new THREE.PlaneGeometry(14, 2.4);
        const waitMat = new THREE.MeshBasicMaterial({
            map: this.waitTex,
            transparent: true,
            depthWrite: false,
            fog: false,
        });
        this.disposableGeometries.push(waitGeom);
        this.disposableMaterials.push(waitMat);
        this.waitPlane = new THREE.Mesh(waitGeom, waitMat);
        this.waitPlane.position.set(0, 1.4, 2.2);
        this.waitPlane.renderOrder = 26;
        this.lyricGroup.add(this.waitPlane);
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
                this.constellationStamp = '';
                this.waitKey = '';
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

    private disposeConstellationRig() {
        if (!this.constellationRig) return;
        this.lyricGroup?.remove(this.constellationRig.root);
        this.constellationRig.dispose();
        this.constellationRig = null;
    }

    private resizeToHost(): boolean {
        if (this.destroyed || !this.renderer || !this.camera || !this.hudCanvas) return false;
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
        if (this.composer) {
            if (resChanged) {
                (this.composer as unknown as { _pixelRatio: number })._pixelRatio = resolution;
            }
            this.composer.setSize(width, height);
        }
        this.camera.aspect = Math.max(0.2, width / Math.max(1, height));
        this.camera.updateProjectionMatrix();

        this.hudCanvas.width = Math.max(1, Math.round(width * resolution));
        this.hudCanvas.height = Math.max(1, Math.round(height * resolution));
        this.lastHudKey = '';
        this.constellationStamp = '';
        this.waitKey = '';
        return true;
    }

    private syncPaletteAndLights(bass: number) {
        const { tuning, seeThrough, isPreviewMode } = this.options;
        const skyAlpha = seeThrough ? 0 : clamp01(tuning.sky);
        const bloomNorm = clamp01(tuning.bloom / 2);

        if (this.bloomPass) {
            this.bloomPass.strength = 0.14 + bloomNorm * 0.34 + bass * 0.14;
            this.bloomPass.radius = 0.52;
            this.bloomPass.threshold = 0.72;
        }
        if (!this.paletteDirty) return;
        this.paletteDirty = false;
        this.accentColor.setStyle(this.colors.highlightAccentCss);

        if (this.renderer) {
            this.renderer.setClearColor(this.colors.ridgeNearHex, seeThrough || skyAlpha < 0.99 ? 0 : 1);
            this.renderer.toneMappingExposure = 1.02 + bloomNorm * 0.34;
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
        if (this.skyStarsPoints) {
            this.skyStarsPoints.visible = skyAlpha > 0.08 && !seeThrough;
        }
        if (this.shootingLines) {
            this.shootingLines.visible = skyAlpha > 0.08 && !seeThrough;
        }

        if (this.fog) {
            this.fog.color.setHex(this.colors.ridgeFarHex);
            this.fog.density = seeThrough ? 0 : clamp01(tuning.mistDensity / 2) * 0.015;
        }
        if (this.hemiLight) {
            this.hemiLight.color.setHex(this.colors.mistHex);
            this.hemiLight.groundColor.setHex(this.colors.ridgeNearHex);
        }
        this.keyLight?.color.setHex(this.colors.mistHex);
        this.rimLight?.color.setHex(this.colors.kurinjiRimHex);

        if (this.kurinjiSlopeMat) {
            this.kurinjiSlopeMat.emissive.setHex(this.colors.kurinjiHex);
            this.kurinjiSlopeMat.emissiveIntensity = 0.32 + bloomNorm * 0.26;
        }
        if (this.kurinjiHeroMat) {
            this.kurinjiHeroMat.emissive.setHex(this.colors.kurinjiRimHex);
            this.kurinjiHeroMat.emissiveIntensity = 0.48 + bloomNorm * 0.34;
        }

        const ridgePalette = [this.colors.ridgeFarHex, this.colors.ridgeMidHex, this.colors.ridgeMidHex, this.colors.ridgeNearHex];
        for (let i = 0; i < this.ridges.length; i += 1) {
            const r = this.ridges[i];
            r.mesh.visible = !seeThrough;
            r.contours.visible = !seeThrough && !isPreviewMode;
            r.mat.color.setHex(ridgePalette[i] ?? this.colors.ridgeMidHex);
            r.contourMat.color.setHex(this.colors.teaHighlightHex);
        }

        for (const r of this.rayBeams) {
            (r.mesh.material as THREE.MeshBasicMaterial).color.setHex(this.colors.mistHex);
        }
        for (const sheet of this.fogSheets) {
            (sheet.mesh.material as THREE.MeshBasicMaterial).color.setHex(this.colors.mistHex);
        }

        const wfVisible = tuning.showWaterfall && !seeThrough && !isPreviewMode;
        if (this.waterfallMesh) this.waterfallMesh.visible = wfVisible;
        if (this.waterfallSplash) this.waterfallSplash.visible = wfVisible;
        this.waterfallMat?.color.setHex(this.colors.waterfallHex);
        this.waterfallSplashMat?.color.setHex(this.colors.mistHex);
    }

    private update3DConstellationLyrics(timeSec: number, dt: number, snapMotion: boolean, pulse: number, bass: number) {
        if (!this.lyricGroup || !this.camera || !this.measureCtx || !this.wireStarGeom || !this.lineStarTexture || !this.waitPlane) {
            return;
        }
        const { lyrics, showText, isPreviewMode, song, tuning } = this.options;
        this.lyricGroup.visible = showText;
        if (!showText) return;

        const bloomNorm = clamp01(tuning.bloom / 2);
        const textMotion = snapMotion ? 0 : clamp01(tuning.textMotion / 2);
        const active = lyrics.activeLine;

        if (!active || active.tokens.length === 0) {
            this.disposeConstellationRig();
            this.constellationStamp = '';
            this.waitPlane.visible = true;
            const wKey = `${lyrics.waitingLabel}|${this.colors.unlitInk}|${document.fonts.status}`;
            if (wKey !== this.waitKey && this.waitCanvas && this.waitCtx && this.waitTex) {
                this.waitKey = wKey;
                this.waitCtx.clearRect(0, 0, this.waitCanvas.width, this.waitCanvas.height);
                const fontStack = resolveThemeFontStack(song.theme);
                this.waitCtx.font = `700 56px "Cormorant Garamond", "Noto Serif Malayalam", "Plus Jakarta Sans", ${fontStack}`;
                this.waitCtx.textAlign = 'center';
                this.waitCtx.textBaseline = 'middle';
                this.waitCtx.fillStyle = this.colors.unlitInk;
                this.waitCtx.fillText(lyrics.waitingLabel, this.waitCanvas.width * 0.5, this.waitCanvas.height * 0.5, this.waitCanvas.width * 0.88);
                this.waitTex.needsUpdate = true;
            }
            return;
        }

        this.waitPlane.visible = false;
        const aspectBucket = Math.round(this.camera.aspect * 16);
        const stamp = [
            active.line.startTime,
            active.line.fullText,
            lyrics.lyricsFontScale,
            isPreviewMode ? 1 : 0,
            aspectBucket,
            document.fonts.status,
            tuning.palette,
            this.options.isDaylight ? 1 : 0,
        ].join('|');

        if (stamp !== this.constellationStamp || !this.constellationRig) {
            this.constellationStamp = stamp;
            this.disposeConstellationRig();
            this.constellationRig = createConstellationRigForLine({
                line: active,
                theme: song.theme,
                colors: this.colors,
                lyricsFontScale: lyrics.lyricsFontScale,
                isPreviewMode,
                aspect: this.camera.aspect,
                wireStarGeom: this.wireStarGeom,
                lineStarTexture: this.lineStarTexture,
                measureCtx: this.measureCtx,
            });
            if (this.constellationRig) {
                this.lyricGroup.add(this.constellationRig.root);
            }
        }

        // Dynamic whole-constellation camera-lock banking in 3D space
        const targetBankY = snapMotion ? 0 : (Math.sin(timeSec * 0.45) * 0.08 + this.camXSpring.x * 0.014) * textMotion;
        const targetBankX = snapMotion ? 0 : (Math.cos(timeSec * 0.36) * 0.045 - bass * 0.05) * textMotion;
        if (snapMotion) {
            this.lyricBankYSpring.x = targetBankY; this.lyricBankYSpring.v = 0;
            this.lyricBankXSpring.x = targetBankX; this.lyricBankXSpring.v = 0;
        } else {
            stepSpring(this.lyricBankYSpring, targetBankY, 28, 8, dt);
            stepSpring(this.lyricBankXSpring, targetBankX, 28, 8, dt);
        }
        this.lyricGroup.rotation.set(this.lyricBankXSpring.x, this.lyricBankYSpring.x, 0);
        this.lyricGroup.position.set(-this.camXSpring.x * 0.12, bass * 0.16 * textMotion, bass * 0.35 * textMotion);

        if (this.constellationRig) {
            updateConstellationRigFrame(this.constellationRig, {
                timeSec,
                dt,
                snapMotion,
                pulse,
                bass,
                textMotion,
                bloomNorm,
                colors: this.colors,
            });
        }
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
            ctx.globalAlpha = 0.48;
            ctx.lineWidth = 1.5;
            ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
            ctx.globalAlpha = 0.2;
            ctx.lineWidth = 1;
            ctx.strokeRect(innerPad, innerPad, w - innerPad * 2, h - innerPad * 2);
            ctx.globalAlpha = 1;
        }

        if (!isPreviewMode && (lyrics.songTitle || lyrics.songArtist)) {
            const padX = Math.max(74, w * 0.055);
            const padY = Math.max(22, h * 0.045);
            const hudSize = Math.max(10, Math.min(13, Math.round(h * 0.017)));
            const badge = 'KERALA // MUNNAR · NEELAKURINJI 3D LINE-STAR';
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
        if (!this.renderer || !this.scene || !this.camera || !this.slopeKurinjiMesh || !this.heroKurinjiMesh || !this.fireflyPoints || !this.fireflyGeom || !this.fireflyMat) {
            return;
        }

        const safeDt = Number.isFinite(dt) ? Math.min(0.05, Math.max(0.001, dt)) : 0.016;
        const rawTime = this.options.currentTime.get();
        const timeSec = Number.isFinite(rawTime) ? rawTime : 0;
        const frozen = this.options.staticMode || this.options.reducedMotion;
        const snapMotion = frozen || this.options.paused;

        const rawPower = this.options.audioPower.get();
        const rawBass = this.options.audioBands.bass.get();
        if ((Number.isFinite(rawPower) && rawPower > 1) || (Number.isFinite(rawBass) && rawBass > 1)) {
            this.byteScaleAudio = true;
        }
        const power = snapMotion ? 0 : normalizeKeralaAudio(Number.isFinite(rawPower) ? rawPower : 0, this.byteScaleAudio);
        const bass = snapMotion ? 0 : normalizeKeralaAudio(Number.isFinite(rawBass) ? rawBass : 0, this.byteScaleAudio);
        const pulse = snapMotion ? 0 : clamp01(power * 0.6 + bass * 0.6);

        const breeze = clamp01(this.options.tuning.breezeSway / 2);
        const bloomNorm = clamp01(this.options.tuning.bloom / 2);
        const animTime = frozen ? 1.4 : timeSec;

        this.syncPaletteAndLights(bass);

        // 1. Dynamic 3D Camera Orbit & Bass Recoil Parallax
        const targetCamX = frozen ? 0 : Math.sin(animTime * 0.3) * (2.2 + breeze * 1.5);
        const targetCamY = frozen ? 2.1 : (2.1 + Math.cos(animTime * 0.24) * 0.85 + bass * 0.45);
        const targetCamZ = frozen ? 22.5 : (22.5 - bass * 1.45 * (0.5 + breeze));
        if (!snapMotion) {
            stepSpring(this.camXSpring, targetCamX, 18, 6.5, safeDt);
            stepSpring(this.camYSpring, targetCamY, 20, 7, safeDt);
            stepSpring(this.camZSpring, targetCamZ, 28, 8.5, safeDt);
        } else {
            this.camXSpring.x = targetCamX; this.camXSpring.v = 0;
            this.camYSpring.x = targetCamY; this.camYSpring.v = 0;
            this.camZSpring.x = targetCamZ; this.camZSpring.v = 0;
        }
        this.camera.position.set(this.camXSpring.x, this.camYSpring.x, this.camZSpring.x);
        this.camera.lookAt(this.camXSpring.x * 0.24, 1.15, -12);

        // 2. Volumetric Diagonal God-Rays + 10 Drifting Light Fog Billows + Animated Waterfall Flow
        const mistScale = clamp01(this.options.tuning.mistDensity / 2);
        for (const r of this.rayBeams) {
            r.mesh.visible = !this.options.seeThrough && mistScale > 0.05;
            if (!r.mesh.visible) continue;
            r.mesh.position.x = r.baseX + Math.sin(animTime * 0.22 + r.phase) * 2.2;
            r.mesh.rotation.z = r.baseRotZ + Math.cos(animTime * 0.18 + r.phase) * 0.03;
            const mat = r.mesh.material as THREE.MeshBasicMaterial;
            mat.opacity = r.baseOpacity * (0.55 + mistScale * 0.55) * (0.85 + bloomNorm * 0.35 + bass * 0.25);
        }
        for (const sheet of this.fogSheets) {
            sheet.mesh.visible = !this.options.seeThrough && mistScale > 0.01;
            if (!sheet.mesh.visible) continue;
            const span = 58;
            const wrapped = ((((sheet.baseX + animTime * sheet.speed) % span) + span) % span) - span * 0.5;
            sheet.mesh.position.x = wrapped;
            sheet.mesh.position.y = sheet.baseY + Math.sin(animTime * 0.38 + sheet.phase) * 0.65;
            const mat = sheet.mesh.material as THREE.MeshBasicMaterial;
            mat.opacity = sheet.baseOpacity * mistScale * (0.9 + bloomNorm * 0.22 + bass * 0.35);
        }
        if (this.waterfallMesh?.visible && this.waterfallMat && this.waterfallSplashMat && this.waterfallSplash && this.waterfallFlowTex) {
            this.waterfallFlowTex.offset.y = -((animTime * 0.75) % 1);
            this.waterfallMat.opacity = 0.44 + bloomNorm * 0.18 + bass * 0.28;
            this.waterfallSplashMat.opacity = 0.45 + bloomNorm * 0.2 + bass * 0.32;
            this.waterfallSplash.scale.set(1 + bass * 0.25, 1 + Math.sin(animTime * 2.2) * 0.1, 1);
        }

        // 3. Verci Shooting Line-Stars streaking across upper valley twilight
        if (!snapMotion) {
            stepShootingStars(this.shootingStarSwarm, safeDt, bass);
        }
        if (this.shootingLines?.visible && this.shootingGeom) {
            for (let i = 0; i < this.shootingStarSwarm.length; i += 1) {
                const s = this.shootingStarSwarm[i];
                const fade = Math.sin(clamp01(s.life / s.maxLife) * Math.PI);
                const dirNorm = Math.hypot(s.vx, s.vy, s.vz) || 1;
                const tx = s.x - (s.vx / dirNorm) * s.length;
                const ty = s.y - (s.vy / dirNorm) * s.length;
                const tz = s.z - (s.vz / dirNorm) * s.length;

                this.shootingPositions[i * 6] = s.x;
                this.shootingPositions[i * 6 + 1] = s.y;
                this.shootingPositions[i * 6 + 2] = s.z;
                this.shootingPositions[i * 6 + 3] = tx;
                this.shootingPositions[i * 6 + 4] = ty;
                this.shootingPositions[i * 6 + 5] = tz;

                this.tmpColor.copy(this.accentColor).multiplyScalar(fade * (0.75 + bloomNorm * 0.45));
                this.shootingColors[i * 6] = this.tmpColor.r;
                this.shootingColors[i * 6 + 1] = this.tmpColor.g;
                this.shootingColors[i * 6 + 2] = this.tmpColor.b;
                this.shootingColors[i * 6 + 3] = 0.05;
                this.shootingColors[i * 6 + 4] = 0.08;
                this.shootingColors[i * 6 + 5] = 0.16;
            }
            (this.shootingGeom.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
            (this.shootingGeom.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
        }

        // 4. Advance & update 320 Slope-Carpeted + 76 Free-Swirling 3D Neelakurinji Blossoms + 240 Fireflies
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
                const sway = Math.sin(animTime * 1.45 + a.phase) * (0.16 + breeze * 0.24 + bass * 0.2);
                this.dummyObj.position.set(a.x, a.y + Math.sin(animTime * 0.9 + a.phase) * 0.07, a.z);
                this.dummyObj.rotation.set(a.tiltX + sway, a.tiltY + sway * 0.5, sway * 0.85);
                this.dummyObj.scale.setScalar(a.scale * (0.72 + fireflyScale * 0.48));
                this.dummyObj.updateMatrix();
                this.slopeKurinjiMesh.setMatrixAt(i, this.dummyObj.matrix);
            }
            this.slopeKurinjiMesh.instanceMatrix.needsUpdate = true;
        }

        if (this.heroKurinjiMesh.visible) {
            for (let i = 0; i < this.heroKurinjiSwarm.length; i += 1) {
                const k = this.heroKurinjiSwarm[i];
                this.dummyObj.position.set(k.x, k.y, k.z);
                this.dummyObj.rotation.set(k.rx, k.ry, k.rz);
                this.dummyObj.scale.setScalar(k.scale * (0.55 + fireflyScale * 0.7));
                this.dummyObj.updateMatrix();
                this.heroKurinjiMesh.setMatrixAt(i, this.dummyObj.matrix);
            }
            this.heroKurinjiMesh.instanceMatrix.needsUpdate = true;
        }

        this.fireflyPoints.visible = fireflyScale > 0.01;
        if (this.fireflyPoints.visible) {
            const activeCount = Math.max(16, Math.floor(MAX_FIREFLIES * clamp01(0.28 + fireflyScale * 0.72)));
            this.fireflyGeom.setDrawRange(0, activeCount);
            this.fireflyMat.size = (this.options.isPreviewMode ? 0.88 : 1.25) * (0.85 + bloomNorm * 0.35) + bass * 0.45;
            for (let i = 0; i < activeCount; i += 1) {
                const b = this.fireflySwarm[i];
                this.fireflyPositions[i * 3] = b.x;
                this.fireflyPositions[i * 3 + 1] = b.y;
                this.fireflyPositions[i * 3 + 2] = b.z;
                const glow = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(animTime * 3.2 + b.phase)) + bass * 0.35;
                const hex = this.colors.fireflyHexes[b.colorSlot % this.colors.fireflyHexes.length] ?? 0xfde68a;
                this.tmpColor.setHex(hex).multiplyScalar(clamp01(glow * (0.5 + fireflyScale * 0.55) * (0.85 + bloomNorm * 0.4)));
                this.fireflyColors[i * 3] = this.tmpColor.r;
                this.fireflyColors[i * 3 + 1] = this.tmpColor.g;
                this.fireflyColors[i * 3 + 2] = this.tmpColor.b;
            }
            (this.fireflyGeom.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
            (this.fireflyGeom.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
        }

        // 5. Update 3D Per-Word Kinetic Lyrics & Verci Line Stars + Optical Bloom Render
        this.update3DConstellationLyrics(timeSec, safeDt, snapMotion, pulse, bass);
        this.drawHudOverlay();

        if (this.composer && !this.options.seeThrough && bloomNorm > 0.01) {
            this.composer.render();
        } else {
            this.renderer.render(this.scene, this.camera);
        }
    }

    renderOnce() {
        if (this.destroyed || this.contextLost || this.width === 0 || !this.renderer?.domElement.isConnected) return;
        this.renderStep(0.016);
    }

    swapSong(song: KeralaSongContext): Promise<boolean> {
        if (this.destroyed) return Promise.resolve(false);
        this.options.song = song;
        this.colors = resolveKeralaColors(this.options.tuning.palette, song.theme, this.options.isDaylight);
        this.paletteDirty = true;
        this.fireflySwarm = createFireflySwarm(song.seed, MAX_FIREFLIES);
        this.heroKurinjiSwarm = createKurinjiHeroSwarm(song.seed, HERO_BLOSSOMS);
        this.shootingStarSwarm = createShootingStars(song.seed, SHOOTING_STARS);
        this.disposeConstellationRig();
        this.constellationStamp = '';
        this.waitKey = '';
        this.lastHudKey = '';
        if (!this.shouldRunLoop()) this.renderOnce();
        return Promise.resolve(true);
    }

    setLyrics(lyrics: KeralaLyricsFrame) {
        if (this.destroyed || this.options.lyrics === lyrics) return;
        this.options.lyrics = lyrics;
        this.lastHudKey = '';
        if (!this.shouldRunLoop()) this.renderOnce();
    }

    setTuning(tuning: KeralaTuning) {
        if (this.destroyed || this.options.tuning === tuning) return;
        this.options.tuning = tuning;
        this.colors = resolveKeralaColors(tuning.palette, this.options.song.theme, this.options.isDaylight);
        this.paletteDirty = true;
        this.lastHudKey = '';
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
            this.constellationStamp = '';
            this.waitKey = '';
        }
        this.paletteDirty = true;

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

        this.disposeConstellationRig();

        this.skyTex?.dispose(); this.skyTex = null;
        this.fogTexture?.dispose(); this.fogTexture = null;
        this.rayTexture?.dispose(); this.rayTexture = null;
        this.fireflyTexture?.dispose(); this.fireflyTexture = null;
        this.lineStarTexture?.dispose(); this.lineStarTexture = null;
        this.waterfallFlowTex?.dispose(); this.waterfallFlowTex = null;
        this.waitTex?.dispose(); this.waitTex = null;
        this.slopeKurinjiMesh?.dispose(); this.slopeKurinjiMesh = null;
        this.heroKurinjiMesh?.dispose(); this.heroKurinjiMesh = null;

        for (const g of this.disposableGeometries) g.dispose();
        for (const m of this.disposableMaterials) m.dispose();
        this.disposableGeometries = [];
        this.disposableMaterials = [];

        this.bloomPass?.materialHighPassFilter.dispose();
        this.bloomPass?.dispose();
        this.outputPass?.dispose();
        this.renderPass?.dispose();
        this.composer?.dispose();
        this.composer = null;
        this.renderPass = null;
        this.bloomPass = null;
        this.outputPass = null;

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
        this.measureCanvas = null;
        this.measureCtx = null;
        this.waitCanvas = null;
        this.waitCtx = null;
    }
}
