import type { MotionValue } from 'framer-motion';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { beatImpact, downbeatImpact } from '../../../stores/motionSignals';
import type { AudioBands, Line, LyricRenderScale, Theme } from '../../../types';
import { resolveThemeFontStack } from '../../../utils/fontStacks';
import { resolveLyricPixelRatio } from '../../../utils/lyricRenderQuality';
import type { KeralaPreparedLine } from '../kerala/keralaSceneModel';
import { createKeralaRng } from '../kerala/keralaSceneModel';
import { stepSpring, type SpringValue } from '../kerala/keralaPhysics';
import { createFireflyGlowTexture } from '../kerala/keralaThreeGeometry';
import {
    buildBananaPlantGeometry,
    buildCoconutPalmGroup,
    buildDetailedKettuvallamGroup,
    buildKeralaHouseGroup,
    buildKettuvallamGeometry,
    buildLanternBowlGeometry,
    buildMangroveBushGeometry,
    buildShoreBankGeometry,
    buildShoreReedGeometry,
    buildVallamCanoeGroup,
    createBackwaterSkyMaterial,
    createBackwaterWaterMaterial,
    evaluateChannelCenterX,
    evaluateChannelHalfWidth,
} from './alleppeyGeometry';
import { resolveAlleppeyColors, type AlleppeyResolvedColors } from './alleppeyPalette';
import {
    BACKWATER_SURFACE_Y,
    createBackwaterFireflies,
    createFloatingLanterns,
    createRainSwarm,
    createRipplePool,
    evaluateLagoonWaveY,
    spawnWaterRipple,
    stepBackwaterSimulation,
    type BackwaterFireflyBody,
    type FloatingLanternBody,
    type HouseboatState,
    type RaindropBody,
    type WaterRippleWave,
} from './alleppeyPhysics';
import {
    createAlleppeyLanternRig,
    updateAlleppeyLanternRigFrame,
    type AlleppeyLanternRig,
} from './alleppeyWord3DBuilder';
import { normalizeAlleppeyTuning } from './tuning';
import type { AlleppeyQuality, AlleppeyTuning } from './types';

// src/components/visualizer/alleppey/createAlleppeyThreeRuntime.ts
// Cinema-grade Alappuzha Backwaters Three.js runtime: GLSL sky scattering + clouds, planar clipped
// water reflections with adaptive cadence & lyric shimmer, instanced Kerala shoreline ecology,
// detailed Kettuvallam & Vallam vessels, riverside homesteads, hysteresis quality scaling, and zero-churn RAF loop.

export type QualityTier = 0 | 1 | 2; // 0 = low, 1 = medium, 2 = high

export interface QualityHysteresisState {
    tier: QualityTier;
    avgFrameMs: number;
    cooldownSec: number;
}

/** Pure FPS hysteresis stepper preventing quality oscillation between tiers. */
export const stepQualityHysteresis = (
    state: QualityHysteresisState,
    mode: AlleppeyQuality,
    frameMs: number,
    dt: number,
): QualityTier => {
    if (mode === 'low') {
        state.tier = 0;
        state.cooldownSec = 0;
        return 0;
    }
    if (mode === 'medium') {
        state.tier = 1;
        state.cooldownSec = 0;
        return 1;
    }
    if (mode === 'high') {
        state.tier = 2;
        state.cooldownSec = 0;
        return 2;
    }

    const alpha = 1 - Math.exp(-3.2 * Math.max(0.001, dt));
    state.avgFrameMs += (Math.min(120, Math.max(4, frameMs)) - state.avgFrameMs) * alpha;
    if (state.cooldownSec > 0) {
        state.cooldownSec = Math.max(0, state.cooldownSec - dt);
        return state.tier;
    }

    if (state.avgFrameMs > 28 && state.tier > 0) {
        state.tier = (state.tier - 1) as QualityTier;
        state.cooldownSec = 2.0;
    } else if (state.avgFrameMs < 18.5 && state.tier < 2) {
        state.tier = (state.tier + 1) as QualityTier;
        state.cooldownSec = 4.0;
    }
    return state.tier;
};

export interface AlleppeySongContext {
    seed: string;
    lines: readonly Line[];
    theme: Theme;
}

export interface AlleppeyLyricsFrame {
    activeLine: KeralaPreparedLine | null;
    completedLine: KeralaPreparedLine | null;
    upcomingText: string;
    lyricsFontScale: number;
    waitingLabel: string;
    songTitle: string;
    songArtist: string;
}

export interface AlleppeyRuntimeOptions {
    host: HTMLDivElement;
    song: AlleppeySongContext;
    tuning: AlleppeyTuning;
    currentTime: MotionValue<number>;
    audioPower: MotionValue<number>;
    audioBands: AudioBands;
    lyrics: AlleppeyLyricsFrame;
    isDaylight: boolean;
    showText: boolean;
    seeThrough: boolean;
    staticMode: boolean;
    reducedMotion: boolean;
    paused: boolean;
    isPreviewMode: boolean;
    renderScale: LyricRenderScale;
    antialias: boolean;
    signal?: AbortSignal;
    onContextLost?: () => void;
    onContextRestored?: () => void;
}

interface PalmActor {
    group: THREE.Group;
    crown: THREE.Group | null;
    baseRotZ: number;
    phase: number;
}

interface SecondaryVessel {
    group: THREE.Object3D;
    baseZ: number;
    baseX: number;
    speed: number;
    phase: number;
    isVallam: boolean;
}

const MAX_RAIN = 150;
const MAX_LANTERNS = 24;
const MAX_FIREFLIES = 160;
const MAX_BANANAS = 28;
const MAX_MANGROVES = 44;
const MAX_REEDS = 84;

const clamp01 = (v: number): number => (v <= 0 ? 0 : v >= 1 ? 1 : v);
const expSmooth = (cur: number, target: number, rate: number, dt: number): number => (
    cur + (target - cur) * (1 - Math.exp(-rate * Math.max(0.001, dt)))
);

const resolveDeviceDprCap = (): number => {
    if (typeof window === 'undefined') return 1.5;
    const isNarrowViewport = window.innerWidth <= 900
        || (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);
    const ceiling = isNarrowViewport ? 1.5 : 2.0;
    return Math.min(window.devicePixelRatio || 1, ceiling);
};

const collectMeshesGeometry = (root: THREE.Object3D, sink: Array<{ dispose: () => void }>) => {
    root.traverse(obj => {
        if (obj instanceof THREE.Mesh && obj.geometry instanceof THREE.BufferGeometry) {
            sink.push(obj.geometry);
        }
    });
};

const readUniformValue = (mat: THREE.ShaderMaterial, key: string): unknown => (
    Object.prototype.hasOwnProperty.call(mat.uniforms, key) ? mat.uniforms[key].value : undefined
);

const setColorUniform = (mat: THREE.ShaderMaterial, key: string, hex: number) => {
    const val = readUniformValue(mat, key);
    if (val instanceof THREE.Color) val.setHex(hex);
};

const setColorCssUniform = (mat: THREE.ShaderMaterial, key: string, css: string) => {
    const val = readUniformValue(mat, key);
    if (val instanceof THREE.Color) val.set(css);
};

const setVec3Uniform = (mat: THREE.ShaderMaterial, key: string, v: THREE.Vector3) => {
    const val = readUniformValue(mat, key);
    if (val instanceof THREE.Vector3) val.copy(v);
};

const alleppeyTuningEqual = (a: AlleppeyTuning, b: AlleppeyTuning): boolean => (
    a.palette === b.palette
    && a.reflectionIntensity === b.reflectionIntensity
    && a.waterCalmness === b.waterCalmness
    && a.showLyricReflection === b.showLyricReflection
    && a.lanternGlow === b.lanternGlow
    && a.cameraDrift === b.cameraDrift
    && a.quality === b.quality
    && a.rainAmount === b.rainAmount
    && a.sky === b.sky
    && a.textMotion === b.textMotion
    && a.bloom === b.bloom
    && a.backwaterFrame === b.backwaterFrame
    && a.showHouseboat === b.showHouseboat
    && a.render.scale === b.render.scale
    && a.render.antialias === b.render.antialias
);

const TIER_REFLECT_SCALE: Record<QualityTier, number> = {
    0: 0.32,
    1: 0.46,
    2: 0.62,
};

const TIER_REFLECT_CADENCE: Record<QualityTier, number> = {
    0: 3,
    1: 2,
    2: 1,
};

export class AlleppeyThreeRuntime {
    private options: AlleppeyRuntimeOptions;
    private renderer: THREE.WebGLRenderer | null = null;
    private scene: THREE.Scene | null = null;
    private camera: THREE.PerspectiveCamera | null = null;
    private mirrorCamera: THREE.PerspectiveCamera | null = null;
    private reflectTarget: THREE.WebGLRenderTarget | null = null;
    private composer: EffectComposer | null = null;
    private bloomPass: UnrealBloomPass | null = null;
    private outputPass: OutputPass | null = null;

    private skyMesh: THREE.Mesh | null = null;
    private skyMat: THREE.ShaderMaterial | null = null;
    private waterMesh: THREE.Mesh | null = null;
    private waterMat: THREE.ShaderMaterial | null = null;
    private waterClipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -BACKWATER_SURFACE_Y + 0.02);

    private ambientLight: THREE.AmbientLight | null = null;
    private hemiLight: THREE.HemisphereLight | null = null;
    private sunLight: THREE.DirectionalLight | null = null;
    private boatLight: THREE.PointLight | null = null;

    private bankMat: THREE.MeshStandardMaterial | null = null;
    private palmMat: THREE.MeshStandardMaterial | null = null;
    private foliageMat: THREE.MeshStandardMaterial | null = null;
    private foliageHighlightMat: THREE.MeshStandardMaterial | null = null;
    private houseWallMat: THREE.MeshStandardMaterial | null = null;
    private houseRoofMat: THREE.MeshStandardMaterial | null = null;
    private houseWoodMat: THREE.MeshStandardMaterial | null = null;
    private houseWindowMat: THREE.MeshStandardMaterial | null = null;

    private boatHullMat: THREE.MeshStandardMaterial | null = null;
    private boatThatchMat: THREE.MeshStandardMaterial | null = null;
    private boatTrimMat: THREE.MeshStandardMaterial | null = null;
    private cabinGlowMat: THREE.MeshStandardMaterial | null = null;
    private lampCoreMat: THREE.MeshBasicMaterial | null = null;

    private palms: PalmActor[] = [];
    private houseboatGroup: THREE.Group | null = null;
    private houseboatState: HouseboatState = { x: 5.6, z: -13.5, speed: 0.36, bobPhase: 0.6, pitch: 0, roll: 0, y: BACKWATER_SURFACE_Y + 0.1 };
    private secondaryVessels: SecondaryVessel[] = [];

    private lanternMeshes: THREE.Group[] = [];
    private lanternOrbMat: THREE.MeshBasicMaterial | null = null;
    private lanternSwarm: FloatingLanternBody[] = [];

    private rainLines: THREE.LineSegments | null = null;
    private rainGeom: THREE.BufferGeometry | null = null;
    private rainMat: THREE.LineBasicMaterial | null = null;
    private rainPositions = new Float32Array(MAX_RAIN * 2 * 3);
    private rainSwarm: RaindropBody[] = [];
    private ripplePool: WaterRippleWave[] = [];

    private fireflyPoints: THREE.Points | null = null;
    private fireflyGeom: THREE.BufferGeometry | null = null;
    private fireflyMat: THREE.PointsMaterial | null = null;
    private fireflyPositions = new Float32Array(MAX_FIREFLIES * 3);
    private fireflyColors = new Float32Array(MAX_FIREFLIES * 3);
    private fireflySwarm: BackwaterFireflyBody[] = [];

    private lyricGroup: THREE.Group | null = null;
    private waitPlane: THREE.Mesh | null = null;
    private waitCanvas: HTMLCanvasElement | null = null;
    private waitCtx: CanvasRenderingContext2D | null = null;
    private waitTex: THREE.CanvasTexture | null = null;
    private measureCanvas: HTMLCanvasElement | null = null;
    private measureCtx: CanvasRenderingContext2D | null = null;
    private rig: AlleppeyLanternRig | null = null;
    private rigStamp = '';
    private waitKey = '';

    private hudCanvas: HTMLCanvasElement | null = null;
    private hudCtx: CanvasRenderingContext2D | null = null;
    private lastHudKey = '';

    private colors: AlleppeyResolvedColors;
    private paletteDirty = true;

    private camXSp: SpringValue = { x: 0, v: 0 };
    private camYSp: SpringValue = { x: 0.95, v: 0 };
    private camZSp: SpringValue = { x: 20.6, v: 0 };

    private smoothBass = 0;
    private smoothLow = 0;
    private smoothMid = 0;
    private smoothHigh = 0;
    private smoothPulse = 0;
    private prevBassTrigger = 0;
    private lastRippleTriggerAt = -10;

    private qualityState: QualityHysteresisState = { tier: 2, avgFrameMs: 16.6, cooldownSec: 0 };
    private appliedTier: QualityTier = 2;
    private frameCounter = 0;
    private isRenderingReflection = false;
    private animClock = 0;

    private width = 0;
    private height = 0;
    private renderRes = 1;
    private rafId = 0;
    private lastPerfMs = 0;
    private destroyed = false;
    private contextLost = false;

    private resizeObserver: ResizeObserver | null = null;
    private disposableGeoms: Array<{ dispose: () => void }> = [];
    private disposableMats: THREE.Material[] = [];
    private disposableTex: THREE.Texture[] = [];
    private disposableTargets: THREE.WebGLRenderTarget[] = [];

    private tmpCol = new THREE.Color();
    private tmpSunDir = new THREE.Vector3();

    private handleContextLost = (e: Event) => {
        e.preventDefault();
        this.contextLost = true;
        this.stopLoop();
        this.options.onContextLost?.();
    };

    private handleContextRestored = () => {
        this.contextLost = false;
        this.options.onContextRestored?.();
    };

    private constructor(options: AlleppeyRuntimeOptions) {
        const normalizedTuning = normalizeAlleppeyTuning(options.tuning);
        this.options = { ...options, tuning: normalizedTuning };
        this.colors = resolveAlleppeyColors(normalizedTuning.palette, options.isDaylight);
        this.appliedTier = stepQualityHysteresis(this.qualityState, normalizedTuning.quality, 16.6, 0.016);
    }

    static create(options: AlleppeyRuntimeOptions): Promise<AlleppeyThreeRuntime> {
        const instance = new AlleppeyThreeRuntime(options);
        if (options.signal?.aborted) {
            return Promise.reject(new DOMException('Aborted', 'AbortError'));
        }
        try {
            instance.init();
            instance.install();
        } catch (err) {
            instance.destroy();
            return Promise.reject(err instanceof Error ? err : new Error(String(err)));
        }
        if (options.signal?.aborted) {
            instance.destroy();
            return Promise.reject(new DOMException('Aborted', 'AbortError'));
        }
        return Promise.resolve(instance);
    }

    private init() {
        const { tuning, seeThrough, antialias, song } = this.options;
        const renderer = new THREE.WebGLRenderer({
            alpha: true,
            antialias,
            powerPreference: 'high-performance',
        });
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = this.colors.exposure;
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.localClippingEnabled = true;
        renderer.autoClear = true;
        renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost, false);
        renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored, false);
        this.renderer = renderer;

        const scene = new THREE.Scene();
        scene.fog = seeThrough ? null : new THREE.FogExp2(this.colors.fogHex, this.colors.fogDensity);
        this.scene = scene;

        const camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.25, 180);
        camera.position.set(0, 0.95, 20.6);
        camera.lookAt(0, 0.2, -16);
        this.camera = camera;
        this.mirrorCamera = new THREE.PerspectiveCamera(44, 16 / 9, 0.25, 180);

        const reflectTarget = new THREE.WebGLRenderTarget(512, 288, {
            minFilter: THREE.LinearFilter,
            magFilter: THREE.LinearFilter,
            depthBuffer: true,
        });
        this.reflectTarget = reflectTarget;
        this.disposableTargets.push(reflectTarget);

        // Lighting hierarchy: Hemisphere bounce + directional solar/lunar + ambient + warm boat glow
        const ambient = new THREE.AmbientLight(this.colors.ambientHex, this.colors.ambientIntensity);
        const hemi = new THREE.HemisphereLight(this.colors.hemiSkyHex, this.colors.hemiGroundHex, 0.68);
        const sun = new THREE.DirectionalLight(this.colors.sunLightHex, this.colors.sunLightIntensity);
        sun.position.set(...this.colors.sunPos);
        const boatLight = new THREE.PointLight(this.colors.lanternHex, 3.2, 22, 1.4);
        boatLight.position.set(0, BACKWATER_SURFACE_Y + 2.0, -11.5);
        scene.add(ambient, hemi, sun, boatLight);
        this.ambientLight = ambient;
        this.hemiLight = hemi;
        this.sunLight = sun;
        this.boatLight = boatLight;

        // 1. Procedural GLSL sky backdrop
        const skyMat = createBackwaterSkyMaterial();
        const skyGeom = new THREE.PlaneGeometry(250, 128, 1, 1);
        const skyMesh = new THREE.Mesh(skyGeom, skyMat);
        skyMesh.position.set(0, 26, -74);
        skyMesh.renderOrder = -20;
        scene.add(skyMesh);
        this.skyMesh = skyMesh;
        this.skyMat = skyMat;
        this.disposableGeoms.push(skyGeom);
        this.disposableMats.push(skyMat);

        // 2. Planar reflection water channel plane
        const waterMat = createBackwaterWaterMaterial(reflectTarget.texture);
        const waterGeom = new THREE.PlaneGeometry(92, 92, 52, 52);
        const waterMesh = new THREE.Mesh(waterGeom, waterMat);
        waterMesh.rotation.x = -Math.PI * 0.5;
        waterMesh.position.set(0, BACKWATER_SURFACE_Y, -22);
        waterMesh.renderOrder = 2;
        scene.add(waterMesh);
        this.waterMesh = waterMesh;
        this.waterMat = waterMat;
        this.disposableGeoms.push(waterGeom);
        this.disposableMats.push(waterMat);

        // 3. Vegetated winding S-curve banks
        const bankMat = new THREE.MeshStandardMaterial({
            color: this.colors.foliageHex,
            roughness: 0.92,
            metalness: 0.04,
        });
        this.bankMat = bankMat;
        this.disposableMats.push(bankMat);
        for (const side of [-1, 1] as const) {
            const bankGeom = buildShoreBankGeometry(side, BACKWATER_SURFACE_Y);
            const bankMesh = new THREE.Mesh(bankGeom, bankMat);
            scene.add(bankMesh);
            this.disposableGeoms.push(bankGeom);
        }

        // 4. Shared scene materials
        const palmMat = new THREE.MeshStandardMaterial({
            color: this.colors.palmHex,
            roughness: 0.88,
            metalness: 0.04,
            side: THREE.DoubleSide,
        });
        const foliageMat = new THREE.MeshStandardMaterial({
            color: this.colors.foliageHex,
            roughness: 0.85,
            metalness: 0.04,
            side: THREE.DoubleSide,
        });
        const foliageHighlightMat = new THREE.MeshStandardMaterial({
            color: this.colors.foliageHighlightHex,
            roughness: 0.82,
            metalness: 0.04,
            side: THREE.DoubleSide,
        });
        const houseWallMat = new THREE.MeshStandardMaterial({ color: this.colors.houseWallHex, roughness: 0.9 });
        const houseRoofMat = new THREE.MeshStandardMaterial({ color: this.colors.houseRoofHex, roughness: 0.78 });
        const houseWoodMat = new THREE.MeshStandardMaterial({ color: this.colors.houseWoodHex, roughness: 0.85 });
        const houseWindowMat = new THREE.MeshStandardMaterial({
            color: this.colors.lanternHex,
            emissive: new THREE.Color(this.colors.lanternHex),
            emissiveIntensity: 1.5,
            roughness: 0.3,
        });
        const boatHullMat = new THREE.MeshStandardMaterial({ color: this.colors.boatWoodHex, roughness: 0.72, side: THREE.DoubleSide });
        const boatThatchMat = new THREE.MeshStandardMaterial({ color: this.colors.boatThatchHex, roughness: 0.9, side: THREE.DoubleSide });
        const boatTrimMat = new THREE.MeshStandardMaterial({ color: this.colors.houseWoodHex, roughness: 0.78 });
        const cabinGlowMat = new THREE.MeshStandardMaterial({
            color: this.colors.lanternHex,
            emissive: new THREE.Color(this.colors.lanternHex),
            emissiveIntensity: 1.9,
            roughness: 0.25,
        });
        const lampCoreMat = new THREE.MeshBasicMaterial({ color: this.colors.lanternHex });
        this.palmMat = palmMat;
        this.foliageMat = foliageMat;
        this.foliageHighlightMat = foliageHighlightMat;
        this.houseWallMat = houseWallMat;
        this.houseRoofMat = houseRoofMat;
        this.houseWoodMat = houseWoodMat;
        this.houseWindowMat = houseWindowMat;
        this.boatHullMat = boatHullMat;
        this.boatThatchMat = boatThatchMat;
        this.boatTrimMat = boatTrimMat;
        this.cabinGlowMat = cabinGlowMat;
        this.lampCoreMat = lampCoreMat;
        this.disposableMats.push(
            palmMat, foliageMat, foliageHighlightMat,
            houseWallMat, houseRoofMat, houseWoodMat, houseWindowMat,
            boatHullMat, boatThatchMat, boatTrimMat, cabinGlowMat, lampCoreMat,
        );

        // 5. Traditional Kerala riverside homesteads along elevated banks
        const housePlacements = [
            { x: -15.8, z: -15.5, rotY: 1.24, scale: 1.0 },
            { x: 16.4, z: -21.0, rotY: -1.32, scale: 0.96 },
            { x: -14.0, z: -32.0, rotY: 1.15, scale: 0.85 },
            { x: 14.2, z: -38.5, rotY: -1.25, scale: 0.8 },
        ];
        for (const hp of housePlacements) {
            const house = buildKeralaHouseGroup({
                wall: houseWallMat,
                roof: houseRoofMat,
                wood: houseWoodMat,
                windowGlow: houseWindowMat,
            });
            house.position.set(hp.x + evaluateChannelCenterX(hp.z) * 0.5, BACKWATER_SURFACE_Y + 0.55, hp.z);
            house.rotation.y = hp.rotY;
            house.scale.setScalar(hp.scale);
            collectMeshesGeometry(house, this.disposableGeoms);
            scene.add(house);
        }

        // 6. Coconut palm clusters framing foreground edges, midground shores & distant bends
        const palmSpecs: Array<[number, number, number, number, number]> = [
            // Foreground framing silhouettes (wide edges keeping center horizon open)
            [-14.6, 5.5, 1, 12.6, 0.2],
            [14.8, 5.0, -1, 12.2, 1.4],
            [-15.8, -0.5, 1, 13.4, 2.3],
            [15.6, -1.2, -1, 12.8, 3.1],
            // Midground riverbank clusters
            [-13.4, -7.2, 1, 11.4, 0.8],
            [13.6, -8.8, -1, 11.9, 1.9],
            [-15.0, -11.5, 1, 13.2, 2.7],
            [14.2, -14.2, -1, 10.8, 0.4],
            [-12.8, -19.2, 1, 12.1, 1.2],
            [13.1, -17.5, -1, 11.5, 2.9],
            [-14.5, -24.0, 1, 13.8, 0.6],
            [13.8, -25.8, -1, 12.5, 2.1],
            [-11.8, -27.5, 1, 10.6, 3.5],
            [12.2, -29.8, -1, 11.2, 1.7],
            // Distant horizon groves
            [-11.4, -34.0, 1, 11.8, 0.9],
            [11.6, -34.5, -1, 11.4, 2.4],
            [-10.2, -39.5, 1, 10.5, 1.5],
            [10.8, -41.0, -1, 10.9, 3.0],
            [-9.5, -45.5, 1, 9.8, 0.3],
            [9.9, -46.8, -1, 10.2, 2.2],
            [-8.8, -51.5, 1, 9.4, 1.1],
            [9.1, -52.2, -1, 9.6, 2.6],
        ];
        palmSpecs.forEach(([px, pz, lean, h, rot], idx) => {
            const cX = evaluateChannelCenterX(pz) * 0.65;
            const grp = buildCoconutPalmGroup(palmMat, lean, h, idx * 1.1);
            grp.position.set(px + cX, BACKWATER_SURFACE_Y + 0.12, pz);
            const baseRotZ = lean * 0.085;
            grp.rotation.z = baseRotZ;
            grp.rotation.y = rot;
            collectMeshesGeometry(grp, this.disposableGeoms);
            scene.add(grp);
            this.palms.push({
                group: grp,
                crown: (grp.userData.crown as THREE.Group | undefined) ?? null,
                baseRotZ,
                phase: idx * 0.72,
            });
        });

        // 7. Instanced Kerala tropical shoreline vegetation (banana plants, mangrove thickets & reeds)
        const vegRng = createKeralaRng(`${song.seed}:alleppey-shore`);
        const dummy = new THREE.Object3D();

        const bananaGeom = buildBananaPlantGeometry();
        const bananaInst = new THREE.InstancedMesh(bananaGeom, foliageHighlightMat, MAX_BANANAS);
        for (let i = 0; i < MAX_BANANAS; i += 1) {
            const side = i % 2 === 0 ? -1 : 1;
            const z = 4 - (i / MAX_BANANAS) * 46 + (vegRng() - 0.5) * 2;
            const edge = evaluateChannelCenterX(z) + side * (evaluateChannelHalfWidth(z) + 1.4 + vegRng() * 3.8);
            dummy.position.set(edge, BACKWATER_SURFACE_Y + 0.38, z);
            dummy.rotation.set(0, vegRng() * Math.PI * 2, (vegRng() - 0.5) * 0.12);
            dummy.scale.setScalar(0.85 + vegRng() * 0.55);
            dummy.updateMatrix();
            bananaInst.setMatrixAt(i, dummy.matrix);
        }
        bananaInst.instanceMatrix.needsUpdate = true;
        scene.add(bananaInst);
        this.disposableGeoms.push(bananaGeom, bananaInst);

        const mangroveGeom = buildMangroveBushGeometry();
        const mangroveInst = new THREE.InstancedMesh(mangroveGeom, foliageMat, MAX_MANGROVES);
        for (let i = 0; i < MAX_MANGROVES; i += 1) {
            const side = i % 2 === 0 ? -1 : 1;
            const z = 6 - (i / MAX_MANGROVES) * 56 + (vegRng() - 0.5) * 2;
            const edge = evaluateChannelCenterX(z) + side * (evaluateChannelHalfWidth(z) + 0.25 + vegRng() * 2.2);
            dummy.position.set(edge, BACKWATER_SURFACE_Y + 0.15, z);
            dummy.rotation.set(0, vegRng() * Math.PI * 2, 0);
            dummy.scale.set(1.1 + vegRng() * 1.1, 0.9 + vegRng() * 0.8, 1.0 + vegRng() * 0.9);
            dummy.updateMatrix();
            mangroveInst.setMatrixAt(i, dummy.matrix);
        }
        mangroveInst.instanceMatrix.needsUpdate = true;
        scene.add(mangroveInst);
        this.disposableGeoms.push(mangroveGeom, mangroveInst);

        const reedGeom = buildShoreReedGeometry();
        const reedInst = new THREE.InstancedMesh(reedGeom, foliageHighlightMat, MAX_REEDS);
        for (let i = 0; i < MAX_REEDS; i += 1) {
            const side = i % 2 === 0 ? -1 : 1;
            const z = 8 - (i / MAX_REEDS) * 52 + (vegRng() - 0.5) * 1.4;
            const edge = evaluateChannelCenterX(z) + side * (evaluateChannelHalfWidth(z) - 0.35 + vegRng() * 0.9);
            dummy.position.set(edge, BACKWATER_SURFACE_Y - 0.04, z);
            dummy.rotation.set(0, vegRng() * Math.PI * 2, (vegRng() - 0.5) * 0.16);
            dummy.scale.setScalar(0.8 + vegRng() * 0.7);
            dummy.updateMatrix();
            reedInst.setMatrixAt(i, dummy.matrix);
        }
        reedInst.instanceMatrix.needsUpdate = true;
        scene.add(reedInst);
        this.disposableGeoms.push(reedGeom, reedInst);

        // 8. Detailed primary Kettuvallam houseboat + distant kettuvallams + slender vallam canoes
        const hbGroup = buildDetailedKettuvallamGroup({
            hull: boatHullMat,
            thatch: boatThatchMat,
            woodTrim: boatTrimMat,
            cabinGlow: cabinGlowMat,
            lampCore: lampCoreMat,
        });
        hbGroup.scale.setScalar(0.8);
        hbGroup.visible = tuning.showHouseboat;
        collectMeshesGeometry(hbGroup, this.disposableGeoms);
        scene.add(hbGroup);
        this.houseboatGroup = hbGroup;

        const distantBoatGeom = buildKettuvallamGeometry();
        this.disposableGeoms.push(distantBoatGeom);
        const distantSpecs = [
            { x: 4.5, z: -29.5, speed: -0.24, scale: 0.48, rotY: Math.PI },
            { x: -3.8, z: -43.0, speed: 0.18, scale: 0.36, rotY: 0 },
        ];
        distantSpecs.forEach((ds, idx) => {
            const db = new THREE.Group();
            const hull = new THREE.Mesh(distantBoatGeom, boatHullMat);
            const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), lampCoreMat);
            lamp.position.set(4.1, 1.05, 0);
            this.disposableGeoms.push(lamp.geometry);
            db.add(hull, lamp);
            db.scale.setScalar(ds.scale);
            db.rotation.y = ds.rotY;
            db.position.set(ds.x, BACKWATER_SURFACE_Y + 0.06, ds.z);
            scene.add(db);
            this.secondaryVessels.push({ group: db, baseZ: ds.z, baseX: ds.x, speed: ds.speed, phase: idx * 2.1, isVallam: false });
        });

        const vallamSpecs = [
            { x: -6.8, z: -8.2, speed: 0.32, rotY: 0.08 },
            { x: 6.4, z: -18.5, speed: -0.28, rotY: Math.PI - 0.1 },
        ];
        vallamSpecs.forEach((vs, idx) => {
            const canoe = buildVallamCanoeGroup(boatHullMat, lampCoreMat);
            canoe.scale.setScalar(0.75);
            canoe.rotation.y = vs.rotY;
            canoe.position.set(vs.x, BACKWATER_SURFACE_Y + 0.06, vs.z);
            collectMeshesGeometry(canoe, this.disposableGeoms);
            scene.add(canoe);
            this.secondaryVessels.push({ group: canoe, baseZ: vs.z, baseX: vs.x, speed: vs.speed, phase: idx * 1.6, isVallam: true });
        });

        // 9. Floating brass oil-lantern bowls bobbing gently on waves
        const bowlGeom = buildLanternBowlGeometry();
        const orbGeom = new THREE.SphereGeometry(0.19, 10, 8);
        const bowlMat = new THREE.MeshStandardMaterial({ color: this.colors.houseWoodHex, roughness: 0.68 });
        const orbMat = new THREE.MeshBasicMaterial({ color: this.colors.lanternHex });
        this.lanternOrbMat = orbMat;
        this.disposableGeoms.push(bowlGeom, orbGeom);
        this.disposableMats.push(bowlMat, orbMat);
        for (let i = 0; i < MAX_LANTERNS; i += 1) {
            const lg = new THREE.Group();
            const bowl = new THREE.Mesh(bowlGeom, bowlMat);
            const orb = new THREE.Mesh(orbGeom, orbMat);
            orb.position.y = 0.2;
            lg.add(bowl, orb);
            scene.add(lg);
            this.lanternMeshes.push(lg);
        }

        // 10. Monsoon rain streaks
        const rainGeom = new THREE.BufferGeometry();
        rainGeom.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
        const rainMat = new THREE.LineBasicMaterial({
            color: this.colors.rainHex,
            transparent: true,
            opacity: 0.28,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        const rainLines = new THREE.LineSegments(rainGeom, rainMat);
        rainLines.frustumCulled = false;
        scene.add(rainLines);
        this.rainLines = rainLines;
        this.rainGeom = rainGeom;
        this.rainMat = rainMat;
        this.disposableGeoms.push(rainGeom);
        this.disposableMats.push(rainMat);

        // 11. Backwater dusk & lantern-night fireflies
        const fireflyTex = createFireflyGlowTexture();
        this.disposableTex.push(fireflyTex);
        const fireflyGeom = new THREE.BufferGeometry();
        fireflyGeom.setAttribute('position', new THREE.BufferAttribute(this.fireflyPositions, 3));
        fireflyGeom.setAttribute('color', new THREE.BufferAttribute(this.fireflyColors, 3));
        const fireflyMat = new THREE.PointsMaterial({
            size: 0.34,
            map: fireflyTex,
            transparent: true,
            opacity: 0.9,
            vertexColors: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            depthTest: false,
        });
        const fireflyPoints = new THREE.Points(fireflyGeom, fireflyMat);
        fireflyPoints.frustumCulled = false;
        fireflyPoints.renderOrder = 15;
        scene.add(fireflyPoints);
        this.fireflyPoints = fireflyPoints;
        this.fireflyGeom = fireflyGeom;
        this.fireflyMat = fireflyMat;
        this.disposableGeoms.push(fireflyGeom);
        this.disposableMats.push(fireflyMat);

        // 12. Foreground 3D lyric channel stage & instrumental waiting line
        const lyricGroup = new THREE.Group();
        scene.add(lyricGroup);
        this.lyricGroup = lyricGroup;

        const waitCanvas = document.createElement('canvas');
        waitCanvas.width = 1024;
        waitCanvas.height = 192;
        this.waitCanvas = waitCanvas;
        this.waitCtx = waitCanvas.getContext('2d');
        const waitTex = new THREE.CanvasTexture(waitCanvas);
        waitTex.colorSpace = THREE.SRGBColorSpace;
        waitTex.generateMipmaps = false;
        waitTex.minFilter = THREE.LinearFilter;
        this.waitTex = waitTex;
        this.disposableTex.push(waitTex);
        const waitMat = new THREE.MeshBasicMaterial({ map: waitTex, transparent: true, opacity: 0.82, depthWrite: false });
        const waitGeom = new THREE.PlaneGeometry(11.6, 2.15);
        const waitPlane = new THREE.Mesh(waitGeom, waitMat);
        waitPlane.position.set(0, 0.55, 0);
        waitPlane.visible = false;
        waitPlane.renderOrder = 22;
        lyricGroup.add(waitPlane);
        this.waitPlane = waitPlane;
        this.disposableGeoms.push(waitGeom);
        this.disposableMats.push(waitMat);

        this.measureCanvas = document.createElement('canvas');
        this.measureCanvas.width = 64;
        this.measureCanvas.height = 64;
        this.measureCtx = this.measureCanvas.getContext('2d');

        const hudCanvas = document.createElement('canvas');
        hudCanvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2';
        this.hudCanvas = hudCanvas;
        this.hudCtx = hudCanvas.getContext('2d');

        // Initialize deterministic swarms
        this.rainSwarm = createRainSwarm(song.seed, MAX_RAIN);
        this.ripplePool = createRipplePool();
        this.lanternSwarm = createFloatingLanterns(song.seed, MAX_LANTERNS);
        this.fireflySwarm = createBackwaterFireflies(song.seed, MAX_FIREFLIES);

        // Post-processing pipeline (HalfFloat composer + restrained UnrealBloomPass + OutputPass)
        const composerTarget = new THREE.WebGLRenderTarget(1, 1, {
            type: THREE.HalfFloatType,
            minFilter: THREE.LinearFilter,
            magFilter: THREE.LinearFilter,
        });
        this.disposableTargets.push(composerTarget);
        const composer = new EffectComposer(renderer, composerTarget);
        composer.addPass(new RenderPass(scene, camera));
        const bloomPass = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.35, 0.42, 0.65);
        composer.addPass(bloomPass);
        const outputPass = new OutputPass();
        composer.addPass(outputPass);
        this.composer = composer;
        this.bloomPass = bloomPass;
        this.outputPass = outputPass;
    }

    private install() {
        if (!this.renderer || !this.hudCanvas) return;
        const webgl = this.renderer.domElement;
        webgl.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
        this.options.host.appendChild(webgl);
        this.options.host.appendChild(this.hudCanvas);

        this.resizeToHost(true);
        this.renderStep(0.016);

        this.resizeObserver = new ResizeObserver(() => {
            if (this.destroyed || !this.resizeToHost()) return;
            if (!this.shouldRunLoop()) this.renderOnce();
        });
        this.resizeObserver.observe(this.options.host);

        if ('fonts' in document) {
            void document.fonts.ready.then(() => {
                if (this.destroyed) return;
                this.rigStamp = '';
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
            const rawMs = Math.max(1, now - this.lastPerfMs);
            const dt = Math.min(0.05, rawMs / 1000);
            this.lastPerfMs = now;
            const prevTier = this.appliedTier;
            const nextTier = stepQualityHysteresis(this.qualityState, this.options.tuning.quality, rawMs, dt);
            if (nextTier !== prevTier) {
                this.appliedTier = nextTier;
                this.resizeToHost(true);
            }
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

    private resizeToHost(force = false): boolean {
        if (this.destroyed || !this.renderer || !this.camera || !this.hudCanvas) return false;
        const w = Math.max(this.options.host.clientWidth, 1);
        const h = Math.max(this.options.host.clientHeight, 1);
        const dprCap = resolveDeviceDprCap();
        const tierDprMax = this.appliedTier === 0 ? Math.min(1.15, dprCap) : this.appliedTier === 1 ? Math.min(1.5, dprCap) : dprCap;
        const res = this.options.isPreviewMode
            ? Math.min(dprCap, 1.5)
            : resolveLyricPixelRatio(tierDprMax, this.options.renderScale);

        if (!force && w === this.width && h === this.height && res === this.renderRes) return false;
        this.width = w;
        this.height = h;
        this.renderRes = res;

        this.renderer.setPixelRatio(res);
        this.renderer.setSize(w, h, false);
        if (this.composer) {
            this.composer.setPixelRatio(res);
            this.composer.setSize(w, h);
        }
        if (this.reflectTarget) {
            const reflScale = TIER_REFLECT_SCALE[this.appliedTier];
            this.reflectTarget.setSize(Math.max(128, Math.round(w * reflScale)), Math.max(72, Math.round(h * reflScale)));
        }
        this.camera.aspect = Math.max(0.2, w / h);
        this.camera.updateProjectionMatrix();

        this.hudCanvas.width = Math.max(1, Math.round(w * res));
        this.hudCanvas.height = Math.max(1, Math.round(h * res));
        this.lastHudKey = '';
        this.rigStamp = '';
        this.waitKey = '';
        return true;
    }

    private syncPresetAppearance(bass: number, animTime: number) {
        const { tuning, seeThrough } = this.options;
        const c = this.colors;
        const bloomNorm = clamp01(tuning.bloom / 2);
        const lanternScale = clamp01(tuning.lanternGlow / 2) * 1.45 + 0.15;

        if (this.paletteDirty) {
            this.paletteDirty = false;
            if (this.scene) {
                this.scene.fog = seeThrough ? null : new THREE.FogExp2(c.fogHex, c.fogDensity);
            }
            if (this.renderer) {
                this.renderer.toneMappingExposure = c.exposure;
                this.renderer.setClearColor(c.waterDeepHex, seeThrough ? 0 : 1);
            }
            if (this.skyMat) {
                setColorUniform(this.skyMat, 'uSkyTop', c.skyTopHex);
                setColorUniform(this.skyMat, 'uSkyMid', c.skyMidHex);
                setColorUniform(this.skyMat, 'uSkyHorizon', c.skyHorizonHex);
                setColorUniform(this.skyMat, 'uSunColor', c.sunColorHex);
                setColorUniform(this.skyMat, 'uSunGlow', c.sunGlowHex);
                this.skyMat.uniforms.uSunDiscOpacity.value = c.sunDiscOpacity;
                setColorUniform(this.skyMat, 'uCloudColor', c.cloudColorHex);
                setColorUniform(this.skyMat, 'uCloudShadow', c.cloudShadowHex);
                this.skyMat.uniforms.uCloudOpacity.value = c.cloudOpacity;
                this.skyMat.uniforms.uStarOpacity.value = c.starOpacity;
                this.tmpSunDir.set(...c.sunPos).normalize();
                setVec3Uniform(this.skyMat, 'uSunDir', this.tmpSunDir);
            }
            if (this.waterMat) {
                setColorUniform(this.waterMat, 'uWaterDeep', c.waterDeepHex);
                setColorUniform(this.waterMat, 'uWaterTint', c.waterTintHex);
                setColorUniform(this.waterMat, 'uWaterSpecular', c.waterSpecularHex);
                setColorUniform(this.waterMat, 'uShoreOcclusion', c.shoreOcclusionHex);
                setColorUniform(this.waterMat, 'uLanternGlow', c.lanternHex);
                setColorCssUniform(this.waterMat, 'uLyricColor', c.litCore);
                this.tmpSunDir.set(...c.sunPos).normalize();
                setVec3Uniform(this.waterMat, 'uSunDir', this.tmpSunDir);
            }
            this.ambientLight?.color.setHex(c.ambientHex);
            if (this.ambientLight) this.ambientLight.intensity = c.ambientIntensity;
            this.hemiLight?.color.setHex(c.hemiSkyHex);
            this.hemiLight?.groundColor.setHex(c.hemiGroundHex);
            this.sunLight?.color.setHex(c.sunLightHex);
            if (this.sunLight) {
                this.sunLight.intensity = c.sunLightIntensity;
                this.sunLight.position.set(...c.sunPos);
            }
            this.bankMat?.color.setHex(c.foliageHex);
            this.palmMat?.color.setHex(c.palmHex);
            this.foliageMat?.color.setHex(c.foliageHex);
            this.foliageHighlightMat?.color.setHex(c.foliageHighlightHex);
            this.houseWallMat?.color.setHex(c.houseWallHex);
            this.houseRoofMat?.color.setHex(c.houseRoofHex);
            this.houseWoodMat?.color.setHex(c.houseWoodHex);
            this.boatHullMat?.color.setHex(c.boatWoodHex);
            this.boatThatchMat?.color.setHex(c.boatThatchHex);
            this.boatTrimMat?.color.setHex(c.houseWoodHex);
            this.houseWindowMat?.color.setHex(c.lanternHex);
            this.houseWindowMat?.emissive.setHex(c.lanternHex);
            this.cabinGlowMat?.color.setHex(c.lanternHex);
            this.cabinGlowMat?.emissive.setHex(c.lanternHex);
            this.lampCoreMat?.color.setHex(c.lanternHex);
            this.lanternOrbMat?.color.setHex(c.lanternHex);
            this.rainMat?.color.setHex(c.rainHex);
        }

        if (this.skyMesh && this.skyMat) {
            this.skyMesh.visible = !seeThrough && tuning.sky > 0.02;
            this.skyMat.uniforms.uOpacity.value = clamp01(tuning.sky);
            this.skyMat.uniforms.uTime.value = animTime;
        }
        if (this.waterMesh && this.waterMat) {
            this.waterMesh.visible = true;
            this.waterMat.uniforms.uSeeThrough.value = seeThrough ? 1 : 0;
            this.waterMat.uniforms.uReflectionIntensity.value = seeThrough ? 0 : clamp01(tuning.reflectionIntensity / 1.5) * 1.5;
            this.waterMat.uniforms.uCalmness.value = Math.max(0, Math.min(2, tuning.waterCalmness));
            this.waterMat.uniforms.uShowLyricReflection.value = tuning.showLyricReflection ? 1 : 0;
        }
        if (this.houseWindowMat) {
            this.houseWindowMat.emissiveIntensity = (0.7 + lanternScale * 1.1 + bass * 0.25);
        }
        if (this.cabinGlowMat) {
            this.cabinGlowMat.emissiveIntensity = (0.85 + lanternScale * 1.25 + bass * 0.35);
        }
        if (this.boatLight) {
            this.boatLight.color.setHex(c.lanternHex);
            this.boatLight.intensity = (1.6 + bass * 1.5) * lanternScale;
        }
        if (this.bloomPass) {
            this.bloomPass.strength = c.bloomStrength * (0.45 + bloomNorm * 0.85) * (0.65 + lanternScale * 0.35) + bass * 0.14;
            this.bloomPass.threshold = c.bloomThreshold;
            this.bloomPass.radius = 0.42;
        }
    }

    private drawHudOverlay() {
        if (!this.hudCanvas || !this.hudCtx) return;
        const { lyrics, isPreviewMode, isDaylight, tuning } = this.options;
        const key = `${this.width}|${this.height}|${this.renderRes}|${isPreviewMode ? 1 : 0}|${isDaylight ? 1 : 0}|${tuning.palette}|${tuning.backwaterFrame ? 1 : 0}|${lyrics.songTitle}|${lyrics.songArtist}`;
        if (key === this.lastHudKey) return;
        this.lastHudKey = key;

        const ctx = this.hudCtx;
        const w = this.width;
        const h = this.height;
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, this.hudCanvas.width, this.hudCanvas.height);
        ctx.setTransform(this.renderRes, 0, 0, this.renderRes, 0, 0);

        if (tuning.backwaterFrame && !isPreviewMode) {
            const pad = Math.max(10, Math.round(Math.min(w, h) * 0.02));
            ctx.strokeStyle = this.colors.frameCss;
            ctx.globalAlpha = 0.42;
            ctx.lineWidth = 1.5;
            ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
            ctx.globalAlpha = 0.18;
            ctx.lineWidth = 1;
            ctx.strokeRect(pad + 5, pad + 5, w - (pad + 5) * 2, h - (pad + 5) * 2);
            ctx.globalAlpha = 1;
        }

        if (!isPreviewMode && (lyrics.songTitle || lyrics.songArtist)) {
            const padX = Math.max(74, w * 0.055);
            const padY = Math.max(22, h * 0.045);
            const hudSize = Math.max(10, Math.min(13, Math.round(h * 0.017)));
            const presetLabel = this.options.tuning.palette === 'goldenHour'
                ? 'GOLDEN HOUR'
                : this.options.tuning.palette === 'monsoon'
                    ? 'MONSOON DUSK'
                    : this.options.tuning.palette === 'lantern'
                        ? 'LANTERN NIGHT'
                        : 'DAWN MIST';
            const badge = `KERALA // ALAPPUZHA BACKWATERS · ${presetLabel}`;
            const meta = `${lyrics.songTitle}${lyrics.songArtist ? ` — ${lyrics.songArtist}` : ''}`.toUpperCase();
            ctx.font = `700 ${hudSize}px ui-monospace, Consolas, monospace`;
            ctx.textBaseline = 'top';
            ctx.textAlign = 'left';
            ctx.fillStyle = this.colors.frameCss;
            ctx.fillText(badge, padX, padY, Math.max(120, w - padX * 2));
            ctx.fillStyle = this.colors.mutedHud;
            ctx.textAlign = 'right';
            ctx.fillText(meta, w - padX, padY, Math.max(120, w * 0.4));
        }
        ctx.restore();
    }

    private updateLyrics(
        timeSec: number,
        dt: number,
        snapMotion: boolean,
        pulse: number,
        bass: number,
    ): { activeCenterX: number; activeGlow: number } {
        if (!this.lyricGroup || !this.camera || !this.measureCtx || !this.waitPlane) {
            return { activeCenterX: 0, activeGlow: 0 };
        }
        const { lyrics, showText, isPreviewMode, song, tuning } = this.options;
        this.lyricGroup.visible = showText;
        if (!showText) return { activeCenterX: 0, activeGlow: 0 };

        const bloomNorm = clamp01(tuning.bloom / 2);
        const textMotion = snapMotion ? 0 : clamp01(tuning.textMotion / 2);
        const displayLine = lyrics.activeLine ?? lyrics.completedLine;
        const isCompleted = !lyrics.activeLine && lyrics.completedLine !== null;

        if (!displayLine || displayLine.tokens.length === 0) {
            this.rig?.root.removeFromParent();
            this.rig?.dispose();
            this.rig = null;
            this.rigStamp = '';
            this.waitPlane.visible = true;
            const wKey = `${lyrics.waitingLabel}|${this.colors.unlitInk}|${document.fonts.status}`;
            if (wKey !== this.waitKey && this.waitCanvas && this.waitCtx && this.waitTex) {
                this.waitKey = wKey;
                this.waitCtx.clearRect(0, 0, this.waitCanvas.width, this.waitCanvas.height);
                this.waitCtx.font = `600 50px "Cormorant Garamond", "Noto Sans Malayalam", "Noto Serif Malayalam", ${resolveThemeFontStack(song.theme)}`;
                this.waitCtx.textAlign = 'center';
                this.waitCtx.textBaseline = 'middle';
                this.waitCtx.strokeStyle = this.colors.rimOutlineCss;
                this.waitCtx.lineWidth = 6;
                this.waitCtx.strokeText(lyrics.waitingLabel, this.waitCanvas.width * 0.5, this.waitCanvas.height * 0.5, this.waitCanvas.width * 0.88);
                this.waitCtx.fillStyle = this.colors.unlitInk;
                this.waitCtx.fillText(lyrics.waitingLabel, this.waitCanvas.width * 0.5, this.waitCanvas.height * 0.5, this.waitCanvas.width * 0.88);
                this.waitTex.needsUpdate = true;
            }
            return { activeCenterX: 0, activeGlow: 0 };
        }

        this.waitPlane.visible = false;
        const aspectBucket = Math.round(this.camera.aspect * 16);
        const stamp = [
            displayLine.line.startTime,
            displayLine.line.fullText,
            isCompleted ? 1 : 0,
            lyrics.upcomingText,
            lyrics.lyricsFontScale,
            isPreviewMode ? 1 : 0,
            aspectBucket,
            document.fonts.status,
            tuning.palette,
            this.options.isDaylight ? 1 : 0,
        ].join('|');

        if (stamp !== this.rigStamp || !this.rig) {
            this.rigStamp = stamp;
            this.rig?.root.removeFromParent();
            this.rig?.dispose();
            this.rig = createAlleppeyLanternRig({
                line: displayLine,
                upcomingText: lyrics.upcomingText,
                isCompletedState: isCompleted,
                theme: song.theme,
                colors: this.colors,
                lyricsFontScale: lyrics.lyricsFontScale,
                isPreviewMode,
                aspect: this.camera.aspect,
                measureCtx: this.measureCtx,
            });
            if (this.rig) this.lyricGroup.add(this.rig.root);
        }

        if (!this.rig) return { activeCenterX: 0, activeGlow: 0 };

        return updateAlleppeyLanternRigFrame(this.rig, {
            timeSec,
            dt,
            snapMotion,
            pulse,
            bass,
            textMotion,
            bloomNorm,
            colors: this.colors,
            onWordShockwave: (x, z) => {
                if (this.options.staticMode || this.options.reducedMotion) return;
                spawnWaterRipple(this.ripplePool, x, z, 0.92 + bass * 0.45, 2.5);
            },
        });
    }

    private renderStep(dt: number) {
        if (this.destroyed || !this.renderer || !this.scene || !this.camera || !this.mirrorCamera || !this.reflectTarget || !this.waterMat || !this.waterMesh || !this.rainGeom || !this.fireflyGeom) {
            return;
        }
        const safeDt = Math.min(0.05, Math.max(0.001, dt));
        this.frameCounter += 1;

        const frozen = this.options.staticMode || this.options.reducedMotion;
        const snapMotion = frozen || this.options.paused;
        const timeSec = this.options.staticMode ? Math.max(0.8, this.options.currentTime.get()) : this.options.currentTime.get();
        if (!snapMotion) this.animClock += safeDt;

        // Direct MotionValue reads inside loop + frame-rate-independent damping
        const normAudio = (v: number): number => clamp01(v > 1.5 ? v / 255 : v);
        const rawPower = frozen ? 0.14 : normAudio(this.options.audioPower.get());
        const rawLow = frozen ? 0.14 : normAudio(this.options.audioBands.lowMid.get());
        const rawMid = frozen ? 0.16 : normAudio(Math.max(this.options.audioBands.mid.get(), this.options.audioBands.vocal.get()));
        const rawHigh = frozen ? 0.12 : normAudio(this.options.audioBands.treble.get());
        const rawBass = frozen ? 0.14 : normAudio(this.options.audioBands.bass.get());
        const liveBeat = frozen ? 0 : clamp01(beatImpact.get());
        const liveDownbeat = frozen ? 0 : clamp01(downbeatImpact.get());

        this.smoothBass = expSmooth(this.smoothBass, Math.max(rawBass, liveDownbeat * 0.85), 11, safeDt);
        this.smoothLow = expSmooth(this.smoothLow, rawLow, 9, safeDt);
        this.smoothMid = expSmooth(this.smoothMid, rawMid, 10, safeDt);
        this.smoothHigh = expSmooth(this.smoothHigh, rawHigh, 12, safeDt);
        this.smoothPulse = expSmooth(this.smoothPulse, clamp01(rawPower * 0.45 + rawMid * 0.45 + liveBeat * 0.4), 10, safeDt);

        const bass = this.smoothBass;
        const pulse = this.smoothPulse;
        const combinedBassTrig = Math.max(rawBass, liveBeat * 0.9);
        const bassHit = !snapMotion && ((combinedBassTrig - this.prevBassTrigger > 0.18 && combinedBassTrig > 0.34) || liveDownbeat > 0.65)
            && (timeSec - this.lastRippleTriggerAt > 0.3);
        if (bassHit) this.lastRippleTriggerAt = timeSec;
        this.prevBassTrigger = combinedBassTrig;

        const animTime = frozen ? 2.4 : this.animClock;
        const waveMotion = Math.max(0.15, (2.0 - clamp01(this.options.tuning.waterCalmness / 2) * 1.65));
        const rainAmt = clamp01((this.options.tuning.rainAmount * this.colors.rainDefaultScale) / 1.5);
        const lanternGlow = clamp01(this.options.tuning.lanternGlow / 2);
        const cameraDrift = frozen ? 0 : clamp01(this.options.tuning.cameraDrift / 2) * 1.4;

        this.syncPresetAppearance(bass, animTime);

        // Gentle boat-like water-level camera drift keeping horizon open for lyrics
        const targetCamX = frozen ? 0 : Math.sin(animTime * 0.22) * (1.25 * cameraDrift);
        const targetCamY = frozen ? 0.95 : (0.95 + Math.cos(animTime * 0.19) * 0.22 * cameraDrift + bass * 0.08);
        const targetCamZ = frozen ? 20.6 : (20.6 + Math.sin(animTime * 0.15) * 0.55 * cameraDrift - bass * 0.35);
        if (!snapMotion) {
            stepSpring(this.camXSp, targetCamX, 16, 6.2, safeDt);
            stepSpring(this.camYSp, targetCamY, 18, 6.5, safeDt);
            stepSpring(this.camZSp, targetCamZ, 20, 7.2, safeDt);
        } else {
            this.camXSp.x = targetCamX; this.camYSp.x = targetCamY; this.camZSp.x = targetCamZ;
        }
        const lookAtX = this.camXSp.x * 0.22;
        const lookAtY = 0.18;
        const lookAtZ = -16;
        this.camera.position.set(this.camXSp.x, this.camYSp.x, this.camZSp.x);
        this.camera.lookAt(lookAtX, lookAtY, lookAtZ);

        if (!snapMotion) {
            stepBackwaterSimulation({
                rain: this.rainSwarm,
                ripples: this.ripplePool,
                lanterns: this.lanternSwarm,
                fireflies: this.fireflySwarm,
                houseboat: this.houseboatState,
                timeSec: animTime,
                dt: safeDt,
                rainAmount: rainAmt,
                waveMotion,
                bass,
                bassTriggered: bassHit,
            });
        }

        // Sway silhouetted coconut palms organically in breeze
        const swayAmp = (0.032 + waveMotion * 0.042 + this.smoothLow * 0.025) * (frozen ? 0 : 1);
        for (const p of this.palms) {
            const sway = Math.sin(animTime * 0.95 + p.phase) * swayAmp;
            p.group.rotation.z = p.baseRotZ + sway * 0.42;
            if (p.crown) {
                p.crown.rotation.z = sway;
                p.crown.rotation.x = Math.cos(animTime * 1.15 + p.phase) * swayAmp * 0.55;
            }
        }

        // Primary Kettuvallam positioned gracefully to starboard/midground away from centered horizon lyrics
        if (this.houseboatGroup) {
            this.houseboatGroup.visible = this.options.tuning.showHouseboat;
            const hx = frozen ? 5.6 : this.houseboatState.x;
            const hy = frozen
                ? evaluateLagoonWaveY(hx, this.houseboatState.z, 2.4, 0.1, waveMotion) + 0.1
                : this.houseboatState.y;
            this.houseboatGroup.position.set(hx, hy, this.houseboatState.z);
            this.houseboatGroup.rotation.z = frozen ? 0 : this.houseboatState.roll;
            this.houseboatGroup.rotation.x = frozen ? 0 : this.houseboatState.pitch;
            this.houseboatGroup.rotation.y = frozen ? 0 : Math.sin(animTime * 0.12) * 0.05;
            if (this.boatLight) {
                this.boatLight.position.set(hx + 3.4, hy + 1.35, this.houseboatState.z + 0.4);
            }
        }

        // Distant Kettuvallams and slender Vallam canoes
        for (const v of this.secondaryVessels) {
            v.group.visible = this.options.tuning.showHouseboat || v.isVallam;
            if (!v.group.visible) continue;
            const driftX = frozen ? v.baseX : (((v.baseX + animTime * v.speed + 24) % 48) - 24);
            const wy = evaluateLagoonWaveY(driftX, v.baseZ, animTime, bass * 0.35, waveMotion);
            v.group.position.set(driftX, wy + 0.06, v.baseZ);
            v.group.rotation.z = Math.sin(animTime * 0.9 + v.phase) * (v.isVallam ? 0.032 : 0.018) * waveMotion;
        }

        // Floating brass oil lanterns bobbing on ripples
        const showLanterns = lanternGlow > 0.04;
        const activeLanternCount = this.appliedTier === 0 ? 12 : MAX_LANTERNS;
        for (let i = 0; i < this.lanternMeshes.length; i += 1) {
            const mesh = this.lanternMeshes[i];
            const b = this.lanternSwarm.at(i);
            mesh.visible = showLanterns && i < activeLanternCount && b !== undefined;
            if (!mesh.visible || !b) continue;
            mesh.position.set(b.x, b.y, b.z);
            mesh.rotation.set(b.tiltX, 0, b.tiltZ);
            const flicker = 0.85 + 0.15 * Math.sin(animTime * 4.5 + b.phase) + bass * 0.22;
            mesh.scale.setScalar(b.scale * (0.68 + lanternGlow * 0.65) * flicker);
        }

        // Monsoon rain streaks
        if (this.rainLines) {
            this.rainLines.visible = rainAmt > 0.04 && !this.options.seeThrough && !frozen;
            if (this.rainLines.visible) {
                const maxForTier = this.appliedTier === 0 ? 50 : this.appliedTier === 1 ? 100 : MAX_RAIN;
                const activeDrops = Math.max(8, Math.floor(maxForTier * rainAmt));
                this.rainGeom.setDrawRange(0, activeDrops * 2);
                for (let i = 0; i < activeDrops; i += 1) {
                    const r = this.rainSwarm[i];
                    this.rainPositions[i * 6] = r.x;
                    this.rainPositions[i * 6 + 1] = r.y;
                    this.rainPositions[i * 6 + 2] = r.z;
                    this.rainPositions[i * 6 + 3] = r.x - r.vx * 0.032;
                    this.rainPositions[i * 6 + 4] = r.y + r.length;
                    this.rainPositions[i * 6 + 5] = r.z;
                }
                (this.rainGeom.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
            }
        }

        // Warm dusk & night fireflies modulated by high frequencies
        if (this.fireflyPoints) {
            const fireflyLimit = this.appliedTier === 0 ? 60 : this.appliedTier === 1 ? 110 : MAX_FIREFLIES;
            this.fireflyGeom.setDrawRange(0, fireflyLimit);
            this.fireflyPoints.visible = this.colors.fireflyOpacity * (0.2 + lanternGlow * 0.8) > 0.05;
            if (this.fireflyPoints.visible) {
                for (let i = 0; i < fireflyLimit; i += 1) {
                    const f = this.fireflySwarm[i];
                    this.fireflyPositions[i * 3] = f.x;
                    this.fireflyPositions[i * 3 + 1] = f.y;
                    this.fireflyPositions[i * 3 + 2] = f.z;
                    const glow = (0.4 + 0.6 * (0.5 + 0.5 * Math.sin(animTime * 2.8 + f.phase)) + this.smoothHigh * 0.35) * this.colors.fireflyOpacity;
                    const hex = this.colors.fireflyHexes[f.colorSlot % this.colors.fireflyHexes.length] ?? 0xfde68a;
                    this.tmpCol.setHex(hex).multiplyScalar(clamp01(glow * (0.45 + lanternGlow * 0.65)));
                    this.fireflyColors[i * 3] = this.tmpCol.r;
                    this.fireflyColors[i * 3 + 1] = this.tmpCol.g;
                    this.fireflyColors[i * 3 + 2] = this.tmpCol.b;
                }
                (this.fireflyGeom.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
                (this.fireflyGeom.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
            }
        }

        const lyricTelemetry = this.updateLyrics(timeSec, safeDt, snapMotion, pulse, bass);
        this.drawHudOverlay();

        // Update water shader uniforms
        this.waterMat.uniforms.uTime.value = animTime;
        this.waterMat.uniforms.uBass.value = bass;
        this.waterMat.uniforms.uLow.value = this.smoothLow;
        this.waterMat.uniforms.uMid.value = this.smoothMid;
        this.waterMat.uniforms.uHigh.value = this.smoothHigh;
        this.waterMat.uniforms.uLyricGlow.value = lyricTelemetry.activeGlow;
        this.waterMat.uniforms.uLyricPosX.value = lyricTelemetry.activeCenterX;
        this.waterMat.uniforms.uLyricWidth.value = this.rig ? Math.max(3.5, this.rig.spanWorldW * 0.55) : 5.5;

        const rippleVecs = this.waterMat.uniforms.uRipples.value as THREE.Vector4[];
        for (let i = 0; i < this.ripplePool.length; i += 1) {
            const rp = this.ripplePool[i];
            rippleVecs[i].set(rp.x, rp.z, rp.age, rp.strength);
        }

        // Selective planar mirror reflection pass with recursion & cadence control
        const cadence = TIER_REFLECT_CADENCE[this.appliedTier];
        const shouldRenderReflection = !this.options.seeThrough
            && !this.isRenderingReflection
            && this.options.tuning.reflectionIntensity > 0.02
            && (snapMotion || (this.frameCounter % cadence === 0));

        if (shouldRenderReflection) {
            this.isRenderingReflection = true;
            const prevLyricVis = this.lyricGroup?.visible ?? true;
            const prevRainVis = this.rainLines?.visible ?? false;
            try {
                this.mirrorCamera.fov = this.camera.fov;
                this.mirrorCamera.aspect = this.camera.aspect;
                this.mirrorCamera.near = this.camera.near;
                this.mirrorCamera.far = this.camera.far;
                this.mirrorCamera.position.set(
                    this.camera.position.x,
                    2 * BACKWATER_SURFACE_Y - this.camera.position.y,
                    this.camera.position.z,
                );
                this.mirrorCamera.lookAt(lookAtX, 2 * BACKWATER_SURFACE_Y - lookAtY, lookAtZ);
                this.mirrorCamera.updateProjectionMatrix();

                this.waterMesh.visible = false;
                if (this.lyricGroup) this.lyricGroup.visible = false;
                if (this.rainLines) this.rainLines.visible = false;

                this.renderer.clippingPlanes = [this.waterClipPlane];
                this.renderer.setRenderTarget(this.reflectTarget);
                this.renderer.clear();
                this.renderer.render(this.scene, this.mirrorCamera);
            } finally {
                this.renderer.clippingPlanes = [];
                this.renderer.setRenderTarget(null);
                this.waterMesh.visible = true;
                if (this.lyricGroup) this.lyricGroup.visible = prevLyricVis;
                if (this.rainLines) this.rainLines.visible = prevRainVis;
                this.isRenderingReflection = false;
            }
        }

        const allowBloom = this.composer
            && this.appliedTier > 0
            && !this.options.seeThrough
            && clamp01(this.options.tuning.bloom / 2) > 0.01;
        if (allowBloom && this.composer) {
            this.composer.render();
        } else {
            this.renderer.render(this.scene, this.camera);
        }
    }

    renderOnce() {
        if (this.destroyed || this.contextLost || this.width === 0 || !this.renderer?.domElement.isConnected) return;
        this.renderStep(0.016);
    }

    swapSong(song: AlleppeySongContext): Promise<boolean> {
        if (this.destroyed) return Promise.resolve(false);
        this.options.song = song;
        this.colors = resolveAlleppeyColors(this.options.tuning.palette, this.options.isDaylight);
        this.paletteDirty = true;
        this.prevBassTrigger = 0;
        this.lastRippleTriggerAt = -10;
        this.rainSwarm = createRainSwarm(song.seed, MAX_RAIN);
        this.lanternSwarm = createFloatingLanterns(song.seed, MAX_LANTERNS);
        this.fireflySwarm = createBackwaterFireflies(song.seed, MAX_FIREFLIES);
        this.rigStamp = '';
        this.waitKey = '';
        this.lastHudKey = '';
        if (!this.shouldRunLoop()) this.renderOnce();
        return Promise.resolve(true);
    }

    setLyrics(lyrics: AlleppeyLyricsFrame) {
        if (this.destroyed || this.options.lyrics === lyrics) return;
        this.options.lyrics = lyrics;
        this.lastHudKey = '';
        if (!this.shouldRunLoop()) this.renderOnce();
    }

    setTuning(rawTuning: AlleppeyTuning) {
        if (this.destroyed || this.options.tuning === rawTuning) return;
        const tuning = normalizeAlleppeyTuning(rawTuning);
        if (alleppeyTuningEqual(this.options.tuning, tuning)) {
            this.options.tuning = tuning;
            return;
        }
        const prevQuality = this.options.tuning.quality;
        this.options.tuning = tuning;
        this.colors = resolveAlleppeyColors(tuning.palette, this.options.isDaylight);
        this.paletteDirty = true;
        this.rigStamp = '';
        this.waitKey = '';
        this.lastHudKey = '';
        if (prevQuality !== tuning.quality) {
            this.appliedTier = stepQualityHysteresis(this.qualityState, tuning.quality, 16.6, 0.016);
            this.resizeToHost(true);
        }
        if (!this.shouldRunLoop()) this.renderOnce();
    }

    setRenderScale(scale: LyricRenderScale) {
        if (this.destroyed || scale === this.options.renderScale) return;
        this.options.renderScale = scale;
        if (this.width > 0 && this.resizeToHost() && !this.shouldRunLoop()) this.renderOnce();
    }

    setAudioSources(audioPower: MotionValue<number>, audioBands: AudioBands) {
        if (this.destroyed || (this.options.audioPower === audioPower && this.options.audioBands === audioBands)) return;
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
        const changed = this.options.isDaylight !== flags.isDaylight
            || this.options.showText !== flags.showText
            || this.options.seeThrough !== flags.seeThrough
            || this.options.staticMode !== flags.staticMode
            || this.options.reducedMotion !== flags.reducedMotion
            || this.options.paused !== flags.paused;
        if (!changed) return;

        const wasRunning = this.shouldRunLoop();
        const themeChanged = this.options.isDaylight !== flags.isDaylight;
        Object.assign(this.options, flags);
        if (themeChanged) {
            this.colors = resolveAlleppeyColors(this.options.tuning.palette, flags.isDaylight);
            this.lastHudKey = '';
            this.rigStamp = '';
            this.waitKey = '';
        }
        this.paletteDirty = true;

        const nowRunning = this.shouldRunLoop();
        if (wasRunning && !nowRunning) {
            this.stopLoop();
            this.renderOnce();
        } else if (!wasRunning && nowRunning) {
            this.startLoop();
        } else {
            this.renderOnce();
        }
    }

    destroy() {
        if (this.destroyed) return;
        this.destroyed = true;
        this.stopLoop();
        this.resizeObserver?.disconnect();
        this.resizeObserver = null;

        if (this.renderer) {
            this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost, false);
            this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored, false);
        }

        this.rig?.root.removeFromParent();
        this.rig?.dispose();
        this.rig = null;

        this.composer?.dispose();
        this.bloomPass?.dispose();
        this.outputPass?.dispose();
        for (const t of this.disposableTargets) t.dispose();
        for (const g of this.disposableGeoms) g.dispose();
        for (const m of this.disposableMats) m.dispose();
        for (const t of this.disposableTex) t.dispose();

        this.renderer?.domElement.remove();
        this.renderer?.dispose();
        this.hudCanvas?.remove();

        this.renderer = null;
        this.scene = null;
        this.camera = null;
        this.mirrorCamera = null;
        this.composer = null;
    }
}
