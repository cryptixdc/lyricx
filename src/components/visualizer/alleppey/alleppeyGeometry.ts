import * as THREE from 'three';

// src/components/visualizer/alleppey/alleppeyGeometry.ts
// 3D geometries and custom GLSL planar reflection water shader for Alleppey Backwaters:
// arched Kettuvallam houseboat silhouette, wind-bending coconut palms, floating brass oil lanterns,
// and real-time rippling backwater shader supporting bass raindrop ripple rings.

/** Builds the iconic silhouetted Kerala Kettuvallam houseboat hull + woven bamboo arched canopy. */
export const buildKettuvallamGeometry = (): THREE.BufferGeometry => {
    const pos: number[] = [];
    const tri = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number) => {
        pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    };
    const quad = (p0: [number, number, number], p1: [number, number, number], p2: [number, number, number], p3: [number, number, number]) => {
        tri(...p0, ...p1, ...p2);
        tri(...p0, ...p2, ...p3);
    };

    // Sculpted curved wooden vallam boat hull (upturned bow & stern prow)
    const segs = 14;
    for (let i = 0; i < segs; i += 1) {
        const u0 = i / segs;
        const u1 = (i + 1) / segs;
        const x0 = (u0 - 0.5) * 9.6;
        const x1 = (u1 - 0.5) * 9.6;
        const prowLift0 = Math.pow(Math.abs(u0 - 0.5) * 2, 2.4) * 1.15;
        const prowLift1 = Math.pow(Math.abs(u1 - 0.5) * 2, 2.4) * 1.15;
        const w0 = Math.max(0.08, Math.sin(u0 * Math.PI) * 0.95);
        const w1 = Math.max(0.08, Math.sin(u1 * Math.PI) * 0.95);

        quad(
            [x0, -0.25 + prowLift0 * 0.55, w0 * 0.5],
            [x1, -0.25 + prowLift1 * 0.55, w1 * 0.5],
            [x1, 0.42 + prowLift1, w1],
            [x0, 0.42 + prowLift0, w0],
        );
        quad(
            [x0, 0.42 + prowLift0, -w0],
            [x1, 0.42 + prowLift1, -w1],
            [x1, -0.25 + prowLift1 * 0.55, -w1 * 0.5],
            [x0, -0.25 + prowLift0 * 0.55, -w0 * 0.5],
        );
    }

    // Woven arched Kettuvallam thatched roof canopy
    const roofSegsX = 10;
    const roofSegsArc = 8;
    for (let ix = 0; ix < roofSegsX; ix += 1) {
        const u0 = ix / roofSegsX;
        const u1 = (ix + 1) / roofSegsX;
        const rx0 = -2.8 + u0 * 5.2;
        const rx1 = -2.8 + u1 * 5.2;
        const archH0 = 1.15 + Math.sin(u0 * Math.PI) * 0.42;
        const archH1 = 1.15 + Math.sin(u1 * Math.PI) * 0.42;

        for (let ia = 0; ia < roofSegsArc; ia += 1) {
            const a0 = -Math.PI * 0.5 + (ia / roofSegsArc) * Math.PI;
            const a1 = -Math.PI * 0.5 + ((ia + 1) / roofSegsArc) * Math.PI;
            const y00 = 0.45 + Math.cos(a0) * archH0;
            const z00 = Math.sin(a0) * 1.05;
            const y01 = 0.45 + Math.cos(a1) * archH0;
            const z01 = Math.sin(a1) * 1.05;
            const y10 = 0.45 + Math.cos(a0) * archH1;
            const z10 = Math.sin(a0) * 1.05;
            const y11 = 0.45 + Math.cos(a1) * archH1;
            const z11 = Math.sin(a1) * 1.05;
            quad([rx0, y00, z00], [rx0, y01, z01], [rx1, y11, z11], [rx1, y10, z10]);
        }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geom.computeVertexNormals();
    return geom;
};

/** Builds a curved coconut palm trunk + drooping pinnate frond canopy for shore silhouettes. */
export const buildCoconutPalmGroup = (material: THREE.Material, leanSign: number, height: number): THREE.Group => {
    const grp = new THREE.Group();

    // Curved segmented trunk
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 8; i += 1) {
        const t = i / 8;
        pts.push(new THREE.Vector3(
            leanSign * Math.pow(t, 1.35) * (height * 0.24),
            t * height,
            Math.sin(t * 2.2) * 0.25,
        ));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const trunkGeom = new THREE.TubeGeometry(curve, 14, 0.24, 7, false);
    const trunkMesh = new THREE.Mesh(trunkGeom, material);
    grp.add(trunkMesh);

    // Crown of arching coconut fronds anchored at tip so crown sways naturally in wind
    const crown = new THREE.Group();
    const tip = pts[pts.length - 1];
    crown.position.copy(tip);
    grp.add(crown);
    grp.userData.crown = crown;

    const FROND_COUNT = 9;
    const frondPos: number[] = [];
    for (let f = 0; f < FROND_COUNT; f += 1) {
        const ang = (f / FROND_COUNT) * Math.PI * 2;
        const len = 3.2 + (f % 3) * 0.55;
        const pitch = 0.25 + (f % 2) * 0.35;
        const segs = 7;
        for (let s = 0; s < segs; s += 1) {
            const t0 = s / segs;
            const t1 = (s + 1) / segs;
            const r0 = t0 * len;
            const r1 = t1 * len;
            const y0 = Math.sin(t0 * Math.PI * 0.72 + pitch) * 1.1 - t0 * t0 * 1.85;
            const y1 = Math.sin(t1 * Math.PI * 0.72 + pitch) * 1.1 - t1 * t1 * 1.85;
            const leafW = Math.sin(t0 * Math.PI) * 0.42 + 0.08;
            const cA = Math.cos(ang);
            const sA = Math.sin(ang);
            const px = -sA * leafW;
            const pz = cA * leafW;
            frondPos.push(
                cA * r0 - px, y0, sA * r0 - pz,
                cA * r0 + px, y0, sA * r0 + pz,
                cA * r1, y1, sA * r1,
            );
        }
    }
    const frondGeom = new THREE.BufferGeometry();
    frondGeom.setAttribute('position', new THREE.Float32BufferAttribute(frondPos, 3));
    frondGeom.computeVertexNormals();
    const frondMesh = new THREE.Mesh(frondGeom, material);
    crown.add(frondMesh);

    return grp;
};

/** Builds a small floating oil-lantern lotus bowl + glowing flame core. */
export const buildLanternBowlGeometry = (): THREE.BufferGeometry => {
    const geom = new THREE.CylinderGeometry(0.42, 0.22, 0.24, 8, 1);
    return geom;
};

/** Creates the custom GLSL planar water-reflection shader supporting bass-triggered raindrop ripples. */
export const createBackwaterWaterMaterial = (reflectionTex: THREE.Texture): THREE.ShaderMaterial => (
    new THREE.ShaderMaterial({
        uniforms: THREE.UniformsUtils.merge([
            THREE.UniformsLib.fog,
            {
                uReflectTex: { value: reflectionTex },
                uTime: { value: 0 },
                uBass: { value: 0 },
                uWaterDeep: { value: new THREE.Color(0x02100c) },
                uWaterTint: { value: new THREE.Color(0x0a3428) },
                uLanternGlow: { value: new THREE.Color(0xfde68a) },
                uRipples: {
                    value: Array.from({ length: 10 }, () => new THREE.Vector4(0, -12, 10, 0)),
                },
            },
        ]),
        vertexShader: `
            #include <fog_pars_vertex>
            varying vec4 vClipPos;
            varying vec3 vWorldPos;
            uniform float uTime;
            uniform float uBass;

            void main() {
                vec4 worldPos = modelMatrix * vec4(position, 1.0);
                float wave = sin(worldPos.x * 0.26 + uTime * 1.15) * 0.08
                    + cos(worldPos.z * 0.34 - uTime * 0.9) * 0.06
                    + sin((worldPos.x + worldPos.z) * 0.5 + uTime * 1.9) * (0.025 + uBass * 0.05);
                worldPos.y += wave;
                vWorldPos = worldPos.xyz;
                vec4 mvPosition = viewMatrix * worldPos;
                vClipPos = projectionMatrix * mvPosition;
                gl_Position = vClipPos;
                #include <fog_vertex>
            }
        `,
        fragmentShader: `
            #include <fog_pars_fragment>
            uniform sampler2D uReflectTex;
            uniform float uTime;
            uniform float uBass;
            uniform vec3 uWaterDeep;
            uniform vec3 uWaterTint;
            uniform vec3 uLanternGlow;
            uniform vec4 uRipples[10];

            varying vec4 vClipPos;
            varying vec3 vWorldPos;

            void main() {
                vec2 ndc = vClipPos.xy / max(0.0001, vClipPos.w);
                vec2 reflectUv = ndc * 0.5 + 0.5;
                reflectUv.y = 1.0 - reflectUv.y;

                // Continuous backwater surface micro-ripples
                float nX = sin(vWorldPos.x * 1.7 + uTime * 2.1) * 0.007
                    + cos(vWorldPos.z * 2.8 - uTime * 1.8) * 0.006;
                float nY = cos(vWorldPos.x * 2.2 - uTime * 1.6) * 0.008
                    + sin(vWorldPos.z * 3.4 + uTime * 2.4) * 0.009;

                float ringHighlight = 0.0;
                for (int i = 0; i < 10; i++) {
                    vec4 rp = uRipples[i];
                    if (rp.z < 2.6 && rp.w > 0.01) {
                        vec2 delta = vWorldPos.xz - rp.xy;
                        float dist = length(delta);
                        float waveFront = rp.z * 4.6;
                        float band = exp(-abs(dist - waveFront) * 1.35) * (1.0 - rp.z / 2.6) * rp.w;
                        float osc = sin((dist - waveFront) * 10.5);
                        vec2 dir = dist > 0.001 ? delta / dist : vec2(0.0);
                        nX += dir.x * osc * band * 0.016;
                        nY += dir.y * osc * band * 0.016;
                        ringHighlight += max(0.0, osc) * band * 0.42;
                    }
                }

                vec2 warpedUv = clamp(reflectUv + vec2(nX, nY), vec2(0.004), vec2(0.996));
                vec3 refl = texture2D(uReflectTex, warpedUv).rgb;

                float distFactor = clamp((-vWorldPos.z + 6.0) / 56.0, 0.0, 1.0);
                float fresnel = mix(0.46, 0.86, distFactor);
                vec3 waterBase = mix(uWaterDeep, uWaterTint, 0.35 + distFactor * 0.45);
                vec3 col = mix(waterBase, refl * vec3(0.84, 0.98, 0.92), fresnel);
                col += mix(uWaterTint * 1.8, uLanternGlow, 0.55) * ringHighlight * (0.65 + uBass * 0.65);

                gl_FragColor = vec4(col, 0.96);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
                #include <fog_fragment>
            }
        `,
        fog: true,
        transparent: true,
        depthWrite: true,
    })
);
