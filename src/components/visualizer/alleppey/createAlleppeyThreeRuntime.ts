import type { MotionValue } from 'framer-motion';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { AudioBands, Line, LyricRenderScale, Theme } from '../../../types';
import { resolveThemeFontStack } from '../../../utils/fontStacks';
import { resolveLyricPixelRatio } from '../../../utils/lyricRenderQuality';
import { stepSpring, type SpringValue } from '../kerala/keralaPhysics';
import { normalizeKeralaAudio, type KeralaPreparedLine } from '../kerala/keralaSceneModel';
import { createFireflyGlowTexture } from '../kerala/keralaThreeGeometry';
import {
    buildCoconutPalmGroup,
    buildKettuvallamGeometry,
    buildLanternBowlGeometry,
    createBackwaterWaterMaterial,
} from './alleppeyGeometry';
import { resolveAlleppeyColors, type AlleppeyResolvedColors } from './alleppeyPalette';
import {
    BACKWATER_SURFACE_Y,
    createBackwaterFireflies,
    createFloatingLanterns,
    createRainSwarm,
    createRipplePool,
    MAX_WATER_RIPPLES,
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
import type { AlleppeyTuning } from './types';

// src/components/visualizer/alleppey/createAlleppeyThreeRuntime.ts
// Three.js WebGL + EffectComposer + planar Water Reflection Alleppey Backwaters runtime:
// rippling dark-emerald lagoon with real-time reflections, monsoon-swaying coconut palms,
// drifting Kettuvallam houseboat silhouette, floating oil lanterns, bass rain ripples, fireflies,
// and lantern-gliding lyrics casting golden droplet shockwaves on the water.

export interface AlleppeySongContext {
    seed: string;
    lines: readonly Line[];
    theme: Theme;
}

export interface AlleppeyLyricsFrame {
    activeLine: KeralaPreparedLine | null;
    nextLine: KeralaPreparedLine | null;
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

interface PalmSpec {
    group: THREE.Group;
    crown: THREE.Group | null;
    baseRotZ: number;
    phase: number;
}

const MAX_RAIN = 150;
const MAX_LANTERNS = 26;
const MAX_FIREFLIES = 180;
const clamp01 = (v: number): number => (v <= 0 ? 0 : v >= 1 ? 1 : v);

const resolveBaseRes = (dpr: number): number => {
    const safe = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
    const isNarrow = typeof window !== 'undefined' && window.innerWidth <= 900;
    return Math.min(isNarrow ? 1.5 : 2, safe);
};

const paintSkyTexture = (colors: AlleppeyResolvedColors): THREE.CanvasTexture => {
    const canvas = document.createElement('canvas');
    canvas.width = 4;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        const g = ctx.createLinearGradient(0, 0, 0, canvas.height);
        g.addColorStop(0, colors.skyTop);
        g.addColorStop(0.55, colors.skyMid);
        g.addColorStop(1, colors.skyHorizon);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 4, 512);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
};

export class AlleppeyThreeRuntime {
    private destroyed = false;
    private contextLost = false;
    private resizeObserver: ResizeObserver | null = null;
    private rafId = 0;
    private lastPerfMs = 0;
    private width = 0;
    private height = 0;
    private renderRes = 1;
    private colors: AlleppeyResolvedColors;
    private paletteDirty = true;
    private byteScaleAudio = false;
    private elapsedSec = 0;
    private prevBass = 0;
    private lastRippleTriggerAt = -10;

    private renderer: THREE.WebGLRenderer | null = null;
    private composer: EffectComposer | null = null;
    private renderPass: RenderPass | null = null;
    private bloomPass: UnrealBloomPass | null = null;
    private outputPass: OutputPass | null = null;
    private reflectTarget: THREE.WebGLRenderTarget | null = null;
    private scene: THREE.Scene | null = null;
    private camera: THREE.PerspectiveCamera | null = null;
    private mirrorCamera: THREE.PerspectiveCamera | null = null;
    private fog: THREE.FogExp2 | null = null;

    private skyMesh: THREE.Mesh | null = null;
    private skyMat: THREE.MeshBasicMaterial | null = null;
    private skyTex: THREE.CanvasTexture | null = null;
    private skyKey = '';

    private waterMesh: THREE.Mesh | null = null;
    private waterMat: THREE.ShaderMaterial | null = null;

    private silhouetteMat: THREE.MeshStandardMaterial | null = null;
    private palms: PalmSpec[] = [];
    private houseboatGroup: THREE.Group | null = null;
    private houseboatState: HouseboatState = {
        x: -14,
        z: -24,
        speed: 0.72,
        bobPhase: 0.8,
        pitch: 0,
        roll: 0,
        y: BACKWATER_SURFACE_Y + 0.12,
    };

    private lanternBowlInst: THREE.InstancedMesh | null = null;
    private lanternBowlMat: THREE.MeshStandardMaterial | null = null;
    private lanternFlameSprites: THREE.Sprite[] = [];
    private lanternFlameMat: THREE.SpriteMaterial | null = null;

    private fireflyTexture: THREE.CanvasTexture | null = null;
    private rainPositions = new Float32Array(MAX_RAIN * 6);
    private rainGeom: THREE.BufferGeometry | null = null;
    private rainMat: THREE.LineBasicMaterial | null = null;
    private rainLines: THREE.LineSegments | null = null;

    private fireflyPositions = new Float32Array(MAX_FIREFLIES * 3);
    private fireflyColors = new Float32Array(MAX_FIREFLIES * 3);
    private fireflyGeom: THREE.BufferGeometry | null = null;
    private fireflyMat: THREE.PointsMaterial | null = null;
    private fireflyPoints: THREE.Points | null = null;

    private rainSwarm: RaindropBody[];
    private ripplePool: WaterRippleWave[] = createRipplePool();
    private lanternSwarm: FloatingLanternBody[];
    private fireflySwarm: BackwaterFireflyBody[];

    private measureCanvas: HTMLCanvasElement | null = null;
    private measureCtx: CanvasRenderingContext2D | null = null;
    private lyricGroup: THREE.Group | null = null;
    private rig: AlleppeyLanternRig | null = null;
    private rigStamp = '';

    private waitCanvas: HTMLCanvasElement | null = null;
    private waitCtx: CanvasRenderingContext2D | null = null;
    private waitTex: THREE.CanvasTexture | null = null;
    private waitPlane: THREE.Mesh | null = null;
    private waitKey = '';

    private hudCanvas: HTMLCanvasElement | null = null;
    private hudCtx: CanvasRenderingContext2D | null = null;
    private lastHudKey = '';

    private camXSp: SpringValue = { x: 0, v: 0 };
    private camYSp: SpringValue = { x: 1.4, v: 0 };
    private camZSp: SpringValue = { x: 21.5, v: 0 };
    private dummyObj = new THREE.Object3D();
    private tmpCol = new THREE.Color();
    private disposableGeoms: THREE.BufferGeometry[] = [];
    private disposableMats: THREE.Material[] = [];

    private handleLostBound = (e: Event) => {
        e.preventDefault();
        this.contextLost = true;
        this.stopLoop();
        this.options.onContextLost?.();
    };

    private handleRestoredBound = () => {
        if (this.destroyed) return;
        this.contextLost = false;
        this.options.onContextRestored?.();
    };

    private constructor(private readonly options: AlleppeyRuntimeOptions) {
        this.colors = resolveAlleppeyColors(options.tuning.palette, options.song.theme, options.isDaylight);
        this.rainSwarm = createRainSwarm(options.song.seed, MAX_RAIN);
        this.lanternSwarm = createFloatingLanterns(options.song.seed, MAX_LANTERNS);
        this.fireflySwarm = createBackwaterFireflies(options.song.seed, MAX_FIREFLIES);
    }

    static async create(options: AlleppeyRuntimeOptions): Promise<AlleppeyThreeRuntime> {
        await new Promise((r) => { window.setTimeout(r, 0); });
        if (options.signal?.aborted) {
            throw new DOMException('Alleppey runtime cancelled', 'AbortError');
        }
        const rt = new AlleppeyThreeRuntime(options);
        try {
            rt.initScene();
            if (options.signal?.aborted) {
                rt.destroy();
                throw new DOMException('Alleppey runtime cancelled', 'AbortError');
            }
            rt.install();
            return rt;
        } catch (err) {
            rt.destroy();
            throw err;
        }
    }

    private initScene() {
        const { antialias, seeThrough, tuning } = this.options;
        const renderer = new THREE.WebGLRenderer({
            alpha: true,
            antialias,
            powerPreference: 'high-performance',
            preserveDrawingBuffer: false,
        });
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.15;
        renderer.domElement.addEventListener('webglcontextlost', this.handleLostBound);
        renderer.domElement.addEventListener('webglcontextrestored', this.handleRestoredBound);
        this.renderer = renderer;

        const scene = new THREE.Scene();
        const fog = new THREE.FogExp2(this.colors.waterDeepHex, 0.015);
        scene.fog = fog;
        this.scene = scene;
        this.fog = fog;

        const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 180);
        camera.position.set(0, 1.4, 21.5);
        this.camera = camera;
        this.mirrorCamera = camera.clone();

        this.reflectTarget = new THREE.WebGLRenderTarget(512, 288, {
            minFilter: THREE.LinearFilter,
            magFilter: THREE.LinearFilter,
            format: THREE.RGBAFormat,
            depthBuffer: true,
        });

        const hemi = new THREE.HemisphereLight(this.colors.mistHex, this.colors.waterDeepHex, 1.1);
        const moonLight = new THREE.DirectionalLight(this.colors.mistHex, 1.3);
        moonLight.position.set(-14, 18, -28);
        const lanternRim = new THREE.DirectionalLight(this.colors.lanternHex, 1.0);
        lanternRim.position.set(14, 6, 10);
        scene.add(hemi, moonLight, lanternRim);

        this.fireflyTexture = createFireflyGlowTexture();

        // Monsoon dusk sky backdrop
        this.skyTex = paintSkyTexture(this.colors);
        this.skyMat = new THREE.MeshBasicMaterial({ map: this.skyTex, depthWrite: false, fog: false, transparent: true });
        const skyGeom = new THREE.PlaneGeometry(240, 130);
        this.disposableGeoms.push(skyGeom);
        this.disposableMats.push(this.skyMat);
        this.skyMesh = new THREE.Mesh(skyGeom, this.skyMat);
        this.skyMesh.position.set(0, 18, -80);
        this.skyMesh.renderOrder = -20;
        scene.add(this.skyMesh);

        // Real-time rippling dark-emerald lagoon reflection plane
        const waterGeom = new THREE.PlaneGeometry(140, 96, 84, 56);
        waterGeom.rotateX(-Math.PI * 0.5);
        this.disposableGeoms.push(waterGeom);
        this.waterMat = createBackwaterWaterMaterial(this.reflectTarget.texture);
        this.disposableMats.push(this.waterMat);
        this.waterMesh = new THREE.Mesh(waterGeom, this.waterMat);
        this.waterMesh.position.set(0, BACKWATER_SURFACE_Y, -22);
        this.waterMesh.renderOrder = 2;
        scene.add(this.waterMesh);

        // Silhouette shores, coconut palms & drifting Kettuvallam houseboat
        this.silhouetteMat = new THREE.MeshStandardMaterial({
            color: this.colors.silhouetteHex,
            roughness: 0.92,
            metalness: 0.04,
            side: THREE.DoubleSide,
        });
        this.disposableMats.push(this.silhouetteMat);

        const shoreSpecs = [
            { x: -19, y: BACKWATER_SURFACE_Y - 0.1, z: -18, lean: 1, h: 12.2, ph: 0.3 },
            { x: -16.2, y: BACKWATER_SURFACE_Y - 0.2, z: -13, lean: 1.2, h: 9.8, ph: 1.5 },
            { x: 18.8, y: BACKWATER_SURFACE_Y - 0.1, z: -17, lean: -1, h: 12.6, ph: 2.7 },
            { x: 15.8, y: BACKWATER_SURFACE_Y - 0.2, z: -12, lean: -1.15, h: 9.6, ph: 3.9 },
            { x: -24, y: BACKWATER_SURFACE_Y - 0.2, z: -32, lean: 0.85, h: 14.5, ph: 4.4 },
            { x: 23, y: BACKWATER_SURFACE_Y - 0.2, z: -34, lean: -0.9, h: 14.0, ph: 5.2 },
        ];
        for (const sp of shoreSpecs) {
            const pGrp = buildCoconutPalmGroup(this.silhouetteMat, sp.lean, sp.h);
            pGrp.position.set(sp.x, sp.y, sp.z);
            pGrp.traverse((obj) => {
                if (obj instanceof THREE.Mesh) {
                    this.disposableGeoms.push(obj.geometry as THREE.BufferGeometry);
                }
            });
            scene.add(pGrp);
            this.palms.push({
                group: pGrp,
                crown: (pGrp.userData.crown as THREE.Group | undefined) ?? null,
                baseRotZ: 0,
                phase: sp.ph,
            });
        }

        const houseboatGrp = new THREE.Group();
        const hbGeom = buildKettuvallamGeometry();
        this.disposableGeoms.push(hbGeom);
        const hbMesh = new THREE.Mesh(hbGeom, this.silhouetteMat);
        const bowGlowMat = new THREE.SpriteMaterial({
            map: this.fireflyTexture,
            color: this.colors.lanternHex,
            transparent: true,
            opacity: 0.95,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        this.disposableMats.push(bowGlowMat);
        const bowLantern = new THREE.Sprite(bowGlowMat);
        bowLantern.position.set(4.3, 0.9, 0.1);
        bowLantern.scale.setScalar(1.35);
        const cabinLantern = new THREE.Sprite(bowGlowMat);
        cabinLantern.position.set(-0.2, 0.95, 1.08);
        cabinLantern.scale.set(1.9, 1.1, 1);
        houseboatGrp.add(hbMesh, bowLantern, cabinLantern);
        houseboatGrp.position.set(this.houseboatState.x, this.houseboatState.y, this.houseboatState.z);
        scene.add(houseboatGrp);
        this.houseboatGroup = houseboatGrp;

        // Floating brass oil-lantern bowls + glowing flame sprites
        const bowlGeom = buildLanternBowlGeometry();
        this.disposableGeoms.push(bowlGeom);
        this.lanternBowlMat = new THREE.MeshStandardMaterial({
            color: 0x451a03,
            emissive: this.colors.lanternHex,
            emissiveIntensity: 0.55,
            roughness: 0.35,
        });
        this.disposableMats.push(this.lanternBowlMat);
        this.lanternBowlInst = new THREE.InstancedMesh(bowlGeom, this.lanternBowlMat, MAX_LANTERNS);
        this.lanternBowlInst.frustumCulled = false;
        scene.add(this.lanternBowlInst);

        this.lanternFlameMat = new THREE.SpriteMaterial({
            map: this.fireflyTexture,
            color: this.colors.lanternHex,
            transparent: true,
            opacity: 0.96,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        this.disposableMats.push(this.lanternFlameMat);
        for (let i = 0; i < MAX_LANTERNS; i += 1) {
            const spr = new THREE.Sprite(this.lanternFlameMat);
            spr.renderOrder = 20;
            scene.add(spr);
            this.lanternFlameSprites.push(spr);
        }

        // Monsoon rain streaks + firefly swarm
        this.rainGeom = new THREE.BufferGeometry();
        this.rainGeom.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
        this.rainMat = new THREE.LineBasicMaterial({
            color: this.colors.rainHex,
            transparent: true,
            opacity: 0.34,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        this.disposableGeoms.push(this.rainGeom);
        this.disposableMats.push(this.rainMat);
        this.rainLines = new THREE.LineSegments(this.rainGeom, this.rainMat);
        this.rainLines.frustumCulled = false;
        scene.add(this.rainLines);

        this.fireflyGeom = new THREE.BufferGeometry();
        this.fireflyGeom.setAttribute('position', new THREE.BufferAttribute(this.fireflyPositions, 3));
        this.fireflyGeom.setAttribute('color', new THREE.BufferAttribute(this.fireflyColors, 3));
        this.fireflyMat = new THREE.PointsMaterial({
            size: 1.05,
            map: this.fireflyTexture,
            vertexColors: true,
            transparent: true,
            opacity: 0.96,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        this.disposableGeoms.push(this.fireflyGeom);
        this.disposableMats.push(this.fireflyMat);
        this.fireflyPoints = new THREE.Points(this.fireflyGeom, this.fireflyMat);
        this.fireflyPoints.frustumCulled = false;
        this.fireflyPoints.renderOrder = 30;
        scene.add(this.fireflyPoints);

        // Lyric lantern group & waiting emblem
        this.measureCanvas = document.createElement('canvas');
        this.measureCanvas.width = 16;
        this.measureCanvas.height = 16;
        this.measureCtx = this.measureCanvas.getContext('2d');
        this.lyricGroup = new THREE.Group();
        scene.add(this.lyricGroup);

        this.waitCanvas = document.createElement('canvas');
        this.waitCanvas.width = 1280;
        this.waitCanvas.height = 200;
        this.waitCtx = this.waitCanvas.getContext('2d');
        this.waitTex = new THREE.CanvasTexture(this.waitCanvas);
        this.waitTex.colorSpace = THREE.SRGBColorSpace;
        const wGeom = new THREE.PlaneGeometry(13.5, 2.1);
        const wMat = new THREE.MeshBasicMaterial({ map: this.waitTex, transparent: true, depthWrite: false, fog: false });
        this.disposableGeoms.push(wGeom);
        this.disposableMats.push(wMat);
        this.waitPlane = new THREE.Mesh(wGeom, wMat);
        this.waitPlane.position.set(0, 1.35, 1.6);
        this.waitPlane.renderOrder = 26;
        this.lyricGroup.add(this.waitPlane);

        // HUD overlay canvas
        this.hudCanvas = document.createElement('canvas');
        this.hudCanvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2';
        this.hudCtx = this.hudCanvas.getContext('2d');

        // Post-processing UnrealBloom
        const composer = new EffectComposer(renderer);
        const renderPass = new RenderPass(scene, camera);
        const bloomPass = new UnrealBloomPass(new THREE.Vector2(640, 360), 0.36, 0.55, 0.72);
        const outputPass = new OutputPass();
        composer.addPass(renderPass);
        composer.addPass(bloomPass);
        composer.addPass(outputPass);
        this.composer = composer;
        this.renderPass = renderPass;
        this.bloomPass = bloomPass;
        this.outputPass = outputPass;

        if (seeThrough) {
            this.skyMesh.visible = false;
            this.waterMesh.visible = false;
        }
        renderer.setClearColor(this.colors.waterDeepHex, seeThrough || tuning.sky < 0.99 ? 0 : 1);
    }

    private install() {
        if (!this.renderer || !this.hudCanvas) return;
        const webgl = this.renderer.domElement;
        webgl.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
        this.options.host.appendChild(webgl);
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

    private resizeToHost(): boolean {
        if (this.destroyed || !this.renderer || !this.camera || !this.hudCanvas) return false;
        const w = Math.max(this.options.host.clientWidth, 1);
        const h = Math.max(this.options.host.clientHeight, 1);
        const res = this.options.isPreviewMode
            ? resolveBaseRes(window.devicePixelRatio)
            : resolveLyricPixelRatio(resolveBaseRes(window.devicePixelRatio), this.options.renderScale);

        if (w === this.width && h === this.height && res === this.renderRes) return false;
        this.width = w;
        this.height = h;
        this.renderRes = res;

        this.renderer.setPixelRatio(res);
        this.renderer.setSize(w, h, false);
        if (this.composer) {
            (this.composer as unknown as { _pixelRatio: number })._pixelRatio = res;
            this.composer.setSize(w, h);
        }
        if (this.reflectTarget) {
            this.reflectTarget.setSize(Math.max(128, Math.round(w * 0.5)), Math.max(72, Math.round(h * 0.5)));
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

    private syncPalette(bass: number) {
        const { tuning, seeThrough, isPreviewMode } = this.options;
        const bloomNorm = clamp01(tuning.bloom / 2);
        if (this.bloomPass) {
            this.bloomPass.strength = 0.16 + bloomNorm * 0.34 + bass * 0.14;
        }
        if (!this.paletteDirty) return;
        this.paletteDirty = false;

        const skyAlpha = seeThrough ? 0 : clamp01(tuning.sky);
        if (this.renderer) {
            this.renderer.setClearColor(this.colors.waterDeepHex, seeThrough || skyAlpha < 0.99 ? 0 : 1);
            this.renderer.toneMappingExposure = 1.05 + bloomNorm * 0.28;
        }
        if (this.skyMesh && this.skyMat) {
            this.skyMesh.visible = skyAlpha > 0.01;
            this.skyMat.opacity = skyAlpha;
            const k = `${this.colors.skyTop}|${this.colors.skyMid}|${this.colors.skyHorizon}`;
            if (k !== this.skyKey) {
                this.skyKey = k;
                const old = this.skyTex;
                this.skyTex = paintSkyTexture(this.colors);
                this.skyMat.map = this.skyTex;
                this.skyMat.needsUpdate = true;
                old?.dispose();
            }
        }
        if (this.fog) {
            this.fog.color.setHex(this.colors.waterDeepHex);
            this.fog.density = seeThrough ? 0 : 0.014;
        }
        if (this.waterMat) {
            (this.waterMat.uniforms.uWaterDeep.value as THREE.Color).setHex(this.colors.waterDeepHex);
            (this.waterMat.uniforms.uWaterTint.value as THREE.Color).setHex(this.colors.waterTintHex);
            (this.waterMat.uniforms.uLanternGlow.value as THREE.Color).setHex(this.colors.lanternHex);
        }
        this.silhouetteMat?.color.setHex(this.colors.silhouetteHex);
        this.lanternBowlMat?.emissive.setHex(this.colors.lanternHex);
        this.lanternFlameMat?.color.setHex(this.colors.lanternHex);
        this.rainMat?.color.setHex(this.colors.rainHex);
        if (this.waterMesh) {
            this.waterMesh.visible = !seeThrough;
        }
        if (this.houseboatGroup) {
            this.houseboatGroup.visible = tuning.showHouseboat && !seeThrough && !isPreviewMode;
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
            ctx.globalAlpha = 0.45;
            ctx.lineWidth = 1.5;
            ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
            ctx.globalAlpha = 0.2;
            ctx.lineWidth = 1;
            ctx.strokeRect(pad + 5, pad + 5, w - (pad + 5) * 2, h - (pad + 5) * 2);
            ctx.globalAlpha = 1;
        }

        if (!isPreviewMode && (lyrics.songTitle || lyrics.songArtist)) {
            const padX = Math.max(74, w * 0.055);
            const padY = Math.max(22, h * 0.045);
            const hudSize = Math.max(10, Math.min(13, Math.round(h * 0.017)));
            const badge = 'KERALA // ALLEPPEY BACKWATERS · MONSOON 3D';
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

    private updateLyrics(timeSec: number, dt: number, snapMotion: boolean, pulse: number, bass: number) {
        if (!this.lyricGroup || !this.camera || !this.measureCtx || !this.waitPlane) return;
        const { lyrics, showText, isPreviewMode, song, tuning } = this.options;
        this.lyricGroup.visible = showText;
        if (!showText) return;

        const bloomNorm = clamp01(tuning.bloom / 2);
        const textMotion = snapMotion ? 0 : clamp01(tuning.textMotion / 2);
        const active = lyrics.activeLine;

        if (!active || active.tokens.length === 0) {
            this.rig?.root.removeFromParent();
            this.rig?.dispose();
            this.rig = null;
            this.rigStamp = '';
            this.waitPlane.visible = true;
            const wKey = `${lyrics.waitingLabel}|${this.colors.unlitInk}|${document.fonts.status}`;
            if (wKey !== this.waitKey && this.waitCanvas && this.waitCtx && this.waitTex) {
                this.waitKey = wKey;
                this.waitCtx.clearRect(0, 0, this.waitCanvas.width, this.waitCanvas.height);
                this.waitCtx.font = `700 54px "Cormorant Garamond", "Noto Serif Malayalam", ${resolveThemeFontStack(song.theme)}`;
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
        const stamp = `${active.line.startTime}|${active.line.fullText}|${lyrics.lyricsFontScale}|${isPreviewMode ? 1 : 0}|${aspectBucket}|${document.fonts.status}|${tuning.palette}|${this.options.isDaylight ? 1 : 0}`;
        if (stamp !== this.rigStamp || !this.rig) {
            this.rigStamp = stamp;
            this.rig?.root.removeFromParent();
            this.rig?.dispose();
            this.rig = createAlleppeyLanternRig({
                line: active,
                theme: song.theme,
                colors: this.colors,
                lyricsFontScale: lyrics.lyricsFontScale,
                isPreviewMode,
                aspect: this.camera.aspect,
                measureCtx: this.measureCtx,
            });
            if (this.rig) this.lyricGroup.add(this.rig.root);
        }

        if (this.rig) {
            updateAlleppeyLanternRigFrame(this.rig, {
                timeSec,
                dt,
                snapMotion,
                pulse,
                bass,
                textMotion,
                bloomNorm,
                colors: this.colors,
                onWordShockwave: (x, z) => {
                    spawnWaterRipple(this.ripplePool, x, z, 1.15, 2.5);
                },
            });
        }
    }

    private renderStep(dt: number) {
        if (this.destroyed || this.contextLost || this.width === 0) return;
        if (!this.renderer || !this.scene || !this.camera || !this.mirrorCamera || !this.waterMesh || !this.waterMat || !this.reflectTarget || !this.lanternBowlInst || !this.rainGeom || !this.fireflyGeom) {
            return;
        }

        const safeDt = Number.isFinite(dt) ? Math.min(0.05, Math.max(0.001, dt)) : 0.016;
        const rawTime = this.options.currentTime.get();
        const timeSec = Number.isFinite(rawTime) ? rawTime : 0;
        const frozen = this.options.staticMode || this.options.reducedMotion;
        const snapMotion = frozen || this.options.paused;
        if (!snapMotion) {
            this.elapsedSec += safeDt;
        }

        const rawPower = this.options.audioPower.get();
        const rawBass = this.options.audioBands.bass.get();
        if ((Number.isFinite(rawPower) && rawPower > 1) || (Number.isFinite(rawBass) && rawBass > 1)) {
            this.byteScaleAudio = true;
        }
        const power = snapMotion ? 0 : normalizeKeralaAudio(Number.isFinite(rawPower) ? rawPower : 0, this.byteScaleAudio);
        const bass = snapMotion ? 0 : normalizeKeralaAudio(Number.isFinite(rawBass) ? rawBass : 0, this.byteScaleAudio);
        const pulse = snapMotion ? 0 : clamp01(power * 0.6 + bass * 0.6);

        const bassHit = !snapMotion && (bass - this.prevBass > 0.14 || bass > 0.72) && (this.elapsedSec - this.lastRippleTriggerAt > 0.28);
        if (bassHit) this.lastRippleTriggerAt = this.elapsedSec;
        this.prevBass = bass;

        this.syncPalette(bass);

        const animTime = frozen ? 1.5 : timeSec;
        const waveMotion = clamp01(this.options.tuning.waveMotion / 2);
        const rainAmt = clamp01(this.options.tuning.rainAmount / 2);
        const lanternGlow = clamp01(this.options.tuning.lanternGlow / 2);

        // Camera smooth backwater drift
        const targetCamX = frozen ? 0 : Math.sin(animTime * 0.26) * (1.8 + waveMotion * 1.1);
        const targetCamY = frozen ? 1.4 : (1.45 + Math.cos(animTime * 0.22) * 0.45 + bass * 0.25);
        const targetCamZ = frozen ? 21.5 : (21.5 - bass * 1.15);
        if (!snapMotion) {
            stepSpring(this.camXSp, targetCamX, 18, 6.5, safeDt);
            stepSpring(this.camYSp, targetCamY, 20, 7, safeDt);
            stepSpring(this.camZSp, targetCamZ, 26, 8, safeDt);
        } else {
            this.camXSp.x = targetCamX; this.camYSp.x = targetCamY; this.camZSp.x = targetCamZ;
        }
        this.camera.position.set(this.camXSp.x, this.camYSp.x, this.camZSp.x);
        this.camera.lookAt(this.camXSp.x * 0.25, 0.4, -12);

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

        // Sway silhouetted coconut palms in monsoon wind
        for (const p of this.palms) {
            const sway = Math.sin(animTime * 1.1 + p.phase) * (0.045 + waveMotion * 0.07 + bass * 0.05);
            p.group.rotation.z = p.baseRotZ + sway * 0.45;
            if (p.crown) {
                p.crown.rotation.z = sway;
                p.crown.rotation.x = Math.cos(animTime * 1.3 + p.phase) * 0.04;
            }
        }

        if (this.houseboatGroup) {
            this.houseboatGroup.position.set(this.houseboatState.x, this.houseboatState.y, this.houseboatState.z);
            this.houseboatGroup.rotation.set(this.houseboatState.pitch, 0, this.houseboatState.roll);
        }

        // Floating oil-lantern bowls & warm flames
        this.lanternBowlInst.visible = lanternGlow > 0.02;
        for (let i = 0; i < this.lanternSwarm.length; i += 1) {
            const l = this.lanternSwarm[i];
            this.dummyObj.position.set(l.x, l.y, l.z);
            this.dummyObj.rotation.set(l.tiltX, 0, l.tiltZ);
            this.dummyObj.scale.setScalar(l.scale);
            this.dummyObj.updateMatrix();
            this.lanternBowlInst.setMatrixAt(i, this.dummyObj.matrix);

            if (i < this.lanternFlameSprites.length) {
                const spr = this.lanternFlameSprites[i];
                spr.visible = lanternGlow > 0.02;
                spr.position.set(l.x, l.y + 0.34 * l.scale, l.z);
                const fFlicker = 0.85 + 0.25 * Math.sin(animTime * 6.5 + l.phase) + bass * 0.35;
                spr.scale.setScalar(l.scale * 1.45 * lanternGlow * fFlicker);
            }
        }
        this.lanternBowlInst.instanceMatrix.needsUpdate = true;

        // Monsoon rain streaks
        if (this.rainLines) {
            this.rainLines.visible = rainAmt > 0.02 && !this.options.seeThrough;
            if (this.rainLines.visible) {
                const activeDrops = Math.max(12, Math.floor(MAX_RAIN * rainAmt));
                this.rainGeom.setDrawRange(0, activeDrops * 2);
                for (let i = 0; i < activeDrops; i += 1) {
                    const r = this.rainSwarm[i];
                    this.rainPositions[i * 6] = r.x;
                    this.rainPositions[i * 6 + 1] = r.y;
                    this.rainPositions[i * 6 + 2] = r.z;
                    this.rainPositions[i * 6 + 3] = r.x - r.vx * 0.035;
                    this.rainPositions[i * 6 + 4] = r.y + r.length;
                    this.rainPositions[i * 6 + 5] = r.z;
                }
                (this.rainGeom.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
            }
        }

        // Backwater fireflies
        for (let i = 0; i < MAX_FIREFLIES; i += 1) {
            const f = this.fireflySwarm[i];
            this.fireflyPositions[i * 3] = f.x;
            this.fireflyPositions[i * 3 + 1] = f.y;
            this.fireflyPositions[i * 3 + 2] = f.z;
            const glow = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(animTime * 3.1 + f.phase)) + bass * 0.3;
            const hex = this.colors.fireflyHexes[f.colorSlot % this.colors.fireflyHexes.length] ?? 0xfde68a;
            this.tmpCol.setHex(hex).multiplyScalar(clamp01(glow * (0.5 + lanternGlow * 0.6)));
            this.fireflyColors[i * 3] = this.tmpCol.r;
            this.fireflyColors[i * 3 + 1] = this.tmpCol.g;
            this.fireflyColors[i * 3 + 2] = this.tmpCol.b;
        }
        (this.fireflyGeom.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
        (this.fireflyGeom.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;

        this.updateLyrics(timeSec, safeDt, snapMotion, pulse, bass);
        this.drawHudOverlay();

        // Update water shader uniforms & render real-time planar mirror pass
        this.waterMat.uniforms.uTime.value = animTime;
        this.waterMat.uniforms.uBass.value = bass;
        const rippleVecs = this.waterMat.uniforms.uRipples.value as THREE.Vector4[];
        for (let i = 0; i < MAX_WATER_RIPPLES; i += 1) {
            const rp = this.ripplePool[i];
            rippleVecs[i].set(rp.x, rp.z, rp.age, rp.strength);
        }

        if (!this.options.seeThrough) {
            this.mirrorCamera.fov = this.camera.fov;
            this.mirrorCamera.aspect = this.camera.aspect;
            this.mirrorCamera.position.set(
                this.camera.position.x,
                2 * BACKWATER_SURFACE_Y - this.camera.position.y,
                this.camera.position.z,
            );
            this.mirrorCamera.lookAt(
                this.camXSp.x * 0.25,
                2 * BACKWATER_SURFACE_Y - 0.4,
                -12,
            );
            this.mirrorCamera.updateProjectionMatrix();

            this.waterMesh.visible = false;
            this.renderer.setRenderTarget(this.reflectTarget);
            this.renderer.clear();
            this.renderer.render(this.scene, this.mirrorCamera);
            this.renderer.setRenderTarget(null);
            this.waterMesh.visible = true;
        }

        if (this.composer && !this.options.seeThrough && clamp01(this.options.tuning.bloom / 2) > 0.01) {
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
        this.colors = resolveAlleppeyColors(this.options.tuning.palette, song.theme, this.options.isDaylight);
        this.paletteDirty = true;
        this.prevBass = 0;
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

    setTuning(tuning: AlleppeyTuning) {
        if (this.destroyed || this.options.tuning === tuning) return;
        this.options.tuning = tuning;
        this.colors = resolveAlleppeyColors(tuning.palette, this.options.song.theme, this.options.isDaylight);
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
            this.colors = resolveAlleppeyColors(this.options.tuning.palette, this.options.song.theme, flags.isDaylight);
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

        this.rig?.root.removeFromParent();
        this.rig?.dispose();
        this.rig = null;

        this.reflectTarget?.dispose(); this.reflectTarget = null;
        this.skyTex?.dispose(); this.skyTex = null;
        this.fireflyTexture?.dispose(); this.fireflyTexture = null;
        this.waitTex?.dispose(); this.waitTex = null;
        this.lanternBowlInst?.dispose(); this.lanternBowlInst = null;

        for (const g of this.disposableGeoms) g.dispose();
        for (const m of this.disposableMats) m.dispose();
        this.disposableGeoms = [];
        this.disposableMats = [];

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
            this.renderer.domElement.removeEventListener('webglcontextlost', this.handleLostBound);
            this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleRestoredBound);
            if (!this.contextLost) {
                try {
                    this.renderer.forceContextLoss();
                } catch {
                    // Ignore release errors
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
