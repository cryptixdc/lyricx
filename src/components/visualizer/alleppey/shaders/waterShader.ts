import * as THREE from 'three';

// src/components/visualizer/alleppey/shaders/waterShader.ts
// Custom GLSL atmospheric sky shader (scattering gradient, drifting FBM clouds, sun/moon halo, stars)
// and cinema-grade backwater planar-reflection water shader with multi-octave normals, shoreline darkening,
// bass raindrop ripples, sun glitter path, and secondary lyric water-reflection shimmer.

export const createBackwaterSkyMaterial = (): THREE.ShaderMaterial => (
    new THREE.ShaderMaterial({
        uniforms: {
            uTime: { value: 0 },
            uSkyTop: { value: new THREE.Color(0x161b2e) },
            uSkyMid: { value: new THREE.Color(0x8a442d) },
            uSkyHorizon: { value: new THREE.Color(0xf2b165) },
            uSunDir: { value: new THREE.Vector3(-0.22, 0.14, -0.96).normalize() },
            uSunColor: { value: new THREE.Color(0xffe4a8) },
            uSunGlow: { value: new THREE.Color(0xf59e42) },
            uSunDiscOpacity: { value: 0.96 },
            uCloudColor: { value: new THREE.Color(0xf0a372) },
            uCloudShadow: { value: new THREE.Color(0x4d2a29) },
            uCloudOpacity: { value: 0.56 },
            uStarOpacity: { value: 0.04 },
            uOpacity: { value: 0.96 },
        },
        vertexShader: `
            varying vec3 vWorldDir;
            void main() {
                vec4 worldPos = modelMatrix * vec4(position, 1.0);
                vWorldDir = worldPos.xyz;
                gl_Position = projectionMatrix * viewMatrix * worldPos;
            }
        `,
        fragmentShader: `
            uniform float uTime;
            uniform vec3 uSkyTop;
            uniform vec3 uSkyMid;
            uniform vec3 uSkyHorizon;
            uniform vec3 uSunDir;
            uniform vec3 uSunColor;
            uniform vec3 uSunGlow;
            uniform float uSunDiscOpacity;
            uniform vec3 uCloudColor;
            uniform vec3 uCloudShadow;
            uniform float uCloudOpacity;
            uniform float uStarOpacity;
            uniform float uOpacity;

            varying vec3 vWorldDir;

            float hash21(vec2 p) {
                p = fract(p * vec2(234.34, 435.345));
                p += dot(p, p + 34.23);
                return fract(p.x * p.y);
            }

            float noise2(vec2 p) {
                vec2 i = floor(p);
                vec2 f = fract(p);
                vec2 u = f * f * (3.0 - 2.0 * f);
                float a = hash21(i);
                float b = hash21(i + vec2(1.0, 0.0));
                float c = hash21(i + vec2(0.0, 1.0));
                float d = hash21(i + vec2(1.0, 1.0));
                return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
            }

            float fbmCloud(vec2 p) {
                float v = 0.0;
                float a = 0.52;
                mat2 m = mat2(0.84, -0.54, 0.54, 0.84);
                for (int i = 0; i < 4; i++) {
                    v += a * noise2(p);
                    p = m * p * 2.04 + vec2(3.7, 1.9);
                    a *= 0.5;
                }
                return v;
            }

            void main() {
                vec3 dir = normalize(vWorldDir);
                float h = clamp(dir.y * 1.65 + 0.08, 0.0, 1.0);

                // Smooth atmospheric three-stop gradient from horizon into zenith
                vec3 sky = mix(uSkyHorizon, uSkyMid, smoothstep(0.0, 0.42, h));
                sky = mix(sky, uSkyTop, smoothstep(0.32, 0.96, h));

                // Solar / lunar horizon atmospheric scattering
                float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
                float mieWide = pow(sunDot, 5.0) * 0.34 + pow(sunDot, 22.0) * 0.42;
                sky += uSunGlow * mieWide * (0.42 + 0.52 * uSunDiscOpacity);

                // Sun or moon disc silhouette above horizon
                float disc = smoothstep(0.9968, 0.9990, sunDot);
                float halo = pow(sunDot, 190.0) * 0.72;
                sky += uSunColor * (disc * 1.15 + halo) * uSunDiscOpacity;

                // Subtle stars in high night sky
                if (uStarOpacity > 0.01 && dir.y > 0.08) {
                    vec2 starGrid = floor(dir.xy * 185.0 + vec2(dir.z * 90.0));
                    float starSeed = hash21(starGrid);
                    if (starSeed > 0.992) {
                        vec2 cellUv = fract(dir.xy * 185.0 + vec2(dir.z * 90.0)) - 0.5;
                        float sparkle = exp(-dot(cellUv, cellUv) * 26.0);
                        float twinkle = 0.55 + 0.45 * sin(uTime * (1.8 + fract(starSeed * 71.0) * 2.5) + starSeed * 40.0);
                        sky += vec3(0.88, 0.94, 1.0) * sparkle * twinkle * uStarOpacity * smoothstep(0.08, 0.45, dir.y);
                    }
                }

                // Soft drifting tropical monsoon / evening clouds
                if (uCloudOpacity > 0.01 && dir.y > -0.02) {
                    vec2 cloudUv = vec2(dir.x / max(0.24, dir.y + 0.24), dir.z / max(0.24, dir.y + 0.24));
                    cloudUv = cloudUv * 0.95 + vec2(uTime * 0.016, uTime * 0.005);
                    float density = fbmCloud(cloudUv * 1.45);
                    float bandMask = smoothstep(0.0, 0.14, dir.y) * (1.0 - smoothstep(0.55, 0.95, dir.y));
                    float cloudAlpha = smoothstep(0.47, 0.78, density) * bandMask * uCloudOpacity;
                    float lightEdge = smoothstep(0.45, 0.85, density + sunDot * 0.22);
                    vec3 cloudCol = mix(uCloudShadow, uCloudColor, lightEdge);
                    cloudCol += uSunGlow * pow(sunDot, 8.0) * 0.28;
                    sky = mix(sky, cloudCol, cloudAlpha);
                }

                gl_FragColor = vec4(sky, uOpacity);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }
        `,
        transparent: true,
        depthWrite: false,
        side: THREE.FrontSide,
    })
);

export const createBackwaterWaterMaterial = (reflectionTex: THREE.Texture): THREE.ShaderMaterial => {
    const mat = new THREE.ShaderMaterial({
        uniforms: THREE.UniformsUtils.merge([
            THREE.UniformsLib.fog,
            {
                uReflectTex: { value: null },
                uTime: { value: 0 },
                uBass: { value: 0 },
                uLow: { value: 0 },
                uMid: { value: 0 },
                uHigh: { value: 0 },
                uCalmness: { value: 1.0 },
                uReflectionIntensity: { value: 1.0 },
                uShowLyricReflection: { value: 1.0 },
                uSeeThrough: { value: 0.0 },
                uWaterDeep: { value: new THREE.Color(0x0b1d19) },
                uWaterTint: { value: new THREE.Color(0x204237) },
                uWaterSpecular: { value: new THREE.Color(0xffba5c) },
                uShoreOcclusion: { value: new THREE.Color(0x07120e) },
                uLanternGlow: { value: new THREE.Color(0xffc15e) },
                uSunDir: { value: new THREE.Vector3(-0.22, 0.14, -0.96).normalize() },
                uLyricColor: { value: new THREE.Color(0xfff5d6) },
                uLyricGlow: { value: 0.0 },
                uLyricPosX: { value: 0.0 },
                uLyricWidth: { value: 7.5 },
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
            uniform float uLow;
            uniform float uCalmness;

            void main() {
                vec4 worldPos = modelMatrix * vec4(position, 1.0);
                float waveScale = mix(1.45, 0.25, clamp(uCalmness * 0.5, 0.0, 1.0));
                float wave = (
                    sin(worldPos.x * 0.28 + uTime * 1.05) * 0.068
                    + cos(worldPos.z * 0.36 - uTime * 0.86) * 0.052
                    + sin((worldPos.x * 0.7 - worldPos.z * 0.55) + uTime * 1.65) * (0.022 + uLow * 0.032)
                    + cos((worldPos.x + worldPos.z) * 0.52 + uTime * 2.1) * (uBass * 0.038)
                ) * waveScale;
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
            uniform float uMid;
            uniform float uHigh;
            uniform float uCalmness;
            uniform float uReflectionIntensity;
            uniform float uShowLyricReflection;
            uniform float uSeeThrough;
            uniform vec3 uWaterDeep;
            uniform vec3 uWaterTint;
            uniform vec3 uWaterSpecular;
            uniform vec3 uShoreOcclusion;
            uniform vec3 uLanternGlow;
            uniform vec3 uSunDir;
            uniform vec3 uLyricColor;
            uniform float uLyricGlow;
            uniform float uLyricPosX;
            uniform float uLyricWidth;
            uniform vec4 uRipples[10];

            varying vec4 vClipPos;
            varying vec3 vWorldPos;

            float hashWater(vec2 p) {
                p = fract(p * vec2(127.1, 311.7));
                p += dot(p, p + 34.45);
                return fract(p.x * p.y);
            }

            float waterNoise(vec2 p) {
                vec2 i = floor(p);
                vec2 f = fract(p);
                vec2 u = f * f * (3.0 - 2.0 * f);
                return mix(
                    mix(hashWater(i), hashWater(i + vec2(1.0, 0.0)), u.x),
                    mix(hashWater(i + vec2(0.0, 1.0)), hashWater(i + vec2(1.0, 1.0)), u.x),
                    u.y
                );
            }

            void main() {
                vec2 ndc = vClipPos.xy / max(0.0001, vClipPos.w);
                vec2 reflectUv = vec2(ndc.x * 0.5 + 0.5, 1.0 - (ndc.y * 0.5 + 0.5));

                float rippleScale = mix(1.55, 0.35, clamp(uCalmness * 0.5, 0.0, 1.0));
                float t = uTime;

                // Multi-octave organic backwater micro-ripples for normal perturbation
                float wA = sin(vWorldPos.x * 1.15 + vWorldPos.z * 0.95 + t * 1.55);
                float wB = cos(vWorldPos.x * 2.15 - vWorldPos.z * 2.4 + t * 2.05);
                float wC = waterNoise(vec2(vWorldPos.x * 0.85 + t * 0.42, vWorldPos.z * 2.6 - t * 0.65)) - 0.5;
                float nX = (wA * 0.0042 + wB * 0.0028 + wC * 0.0065) * rippleScale;
                float nY = (cos(vWorldPos.x * 1.65 - t * 1.3) * 0.0046 + sin(vWorldPos.z * 3.1 + t * 2.1) * 0.0052 + wC * 0.007) * rippleScale;

                float ringHighlight = 0.0;
                for (int i = 0; i < 10; i++) {
                    vec4 rp = uRipples[i];
                    if (rp.z < 2.8 && rp.w > 0.01) {
                        vec2 delta = vWorldPos.xz - rp.xy;
                        float dist = length(delta);
                        float waveFront = rp.z * 4.35;
                        float band = exp(-abs(dist - waveFront) * 1.3) * (1.0 - rp.z / 2.8) * rp.w;
                        float osc = sin((dist - waveFront) * 10.2);
                        vec2 dir = dist > 0.001 ? delta / dist : vec2(0.0);
                        nX += dir.x * osc * band * 0.014;
                        nY += dir.y * osc * band * 0.016;
                        ringHighlight += max(0.0, osc) * band * 0.38;
                    }
                }

                // Distance damping prevents aliasing artifacts near distant horizon
                float distFactor = clamp((-vWorldPos.z + 8.0) / 56.0, 0.0, 1.0);
                float uvDamp = mix(1.0, 0.45, distFactor);
                vec2 warpedUv = clamp(reflectUv + vec2(nX, nY) * uvDamp, vec2(0.003), vec2(0.997));
                vec3 refl = texture2D(uReflectTex, warpedUv).rgb;

                // View-angle Fresnel blending with shoreline shadow dampening
                vec3 viewDir = normalize(cameraPosition - vWorldPos);
                vec3 waterNormal = normalize(vec3(-nX * 16.0, 1.0, -nY * 16.0));
                float ndotv = clamp(dot(waterNormal, viewDir), 0.0, 1.0);
                float fresnel = mix(0.24, 0.88, pow(1.0 - ndotv, 2.6)) * clamp(uReflectionIntensity, 0.0, 1.5);
                fresnel = clamp(fresnel + distFactor * 0.12 * clamp(uReflectionIntensity, 0.0, 1.0), 0.0, 0.94);

                // Soft bank-edge shoreline occlusion following winding S-curve banks
                float bankCurve = sin(vWorldPos.z * 0.075) * 2.1;
                float channelHalfW = mix(12.2, 8.6, distFactor);
                float bankDist = abs(vWorldPos.x - bankCurve);
                float shoreDark = smoothstep(channelHalfW - 4.0, channelHalfW + 1.5, bankDist);

                vec3 waterBody = mix(uWaterDeep, uWaterTint, 0.32 + (1.0 - ndotv) * 0.42);
                waterBody = mix(waterBody, uShoreOcclusion, shoreDark * 0.72);

                float reflMix = uSeeThrough > 0.5 ? 0.0 : fresnel * (1.0 - shoreDark * 0.42);
                vec3 col = mix(waterBody, refl, reflMix);

                // Horizon sheen & anisotropic silky solar/lunar water shimmer (no grid dots)
                vec3 sunDir = normalize(uSunDir);
                vec3 sunRefl = reflect(-sunDir, waterNormal);
                float glitter = pow(max(dot(viewDir, sunRefl), 0.0), 48.0);
                float pathBroad = pow(max(dot(viewDir, reflect(-normalize(vec3(sunDir.x, max(0.08, sunDir.y), sunDir.z)), vec3(0.0, 1.0, 0.0))), 0.0), 12.0);
                float streakNoise = waterNoise(vec2(vWorldPos.x * 1.15 + nX * 55.0 + t * 0.25, vWorldPos.z * 6.8 - t * 1.35));
                float fineStreak = waterNoise(vec2(vWorldPos.x * 2.4 - t * 0.35, vWorldPos.z * 12.5 + t * 1.6));
                float shimmerSpark = smoothstep(0.56, 0.92, streakNoise * 0.65 + fineStreak * 0.35);
                col += uWaterSpecular * (glitter * (0.48 + uHigh * 0.24) + pathBroad * shimmerSpark * 0.34) * (1.0 - shoreDark * 0.78);

                // Subtle expanding bass/raindrop ripple highlights
                col += mix(uWaterTint * 1.9, uLanternGlow, 0.58) * ringHighlight * (0.48 + uBass * 0.55) * (1.0 - shoreDark * 0.5);

                // Secondary shimmering reflection under active lyrics (no crisp duplicated text)
                float lyricAlpha = 0.0;
                if (uShowLyricReflection > 0.5 && uLyricGlow > 0.01) {
                    float dx = (vWorldPos.x - uLyricPosX + sin(vWorldPos.z * 2.6 + t * 2.4) * 0.38) / max(1.6, uLyricWidth);
                    float dz = (vWorldPos.z + 2.5) / 7.8;
                    float radial = exp(-dx * dx * 1.35) * exp(-dz * dz * 1.15);
                    float waterScan = 0.62 + 0.38 * sin(vWorldPos.z * 5.4 - t * 2.8 + wA * 2.2);
                    float lyricMask = radial * waterScan * uLyricGlow * clamp(uReflectionIntensity, 0.25, 1.25);
                    col += uLyricColor * lyricMask * (0.14 + uMid * 0.09);
                    lyricAlpha = lyricMask * 0.42;
                }

                // Soft horizon distance sheen
                col = mix(col, mix(col, uWaterTint * 1.15, 0.25), distFactor * 0.45);

                if (uSeeThrough > 0.5) {
                    float alphaSheen = clamp(
                        glitter * 0.65 + pathBroad * shimmerSpark * 0.25 + ringHighlight * 0.75 + lyricAlpha + fresnel * 0.14,
                        0.0,
                        0.68
                    );
                    gl_FragColor = vec4(col, alphaSheen);
                    #include <tonemapping_fragment>
                    #include <colorspace_fragment>
                    return;
                }

                gl_FragColor = vec4(col, 0.97);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
                #include <fog_fragment>
            }
        `,
        fog: true,
        transparent: true,
        depthWrite: true,
    });
    // Assign WebGLRenderTarget texture after merge() so Three.js preserves live reflection texture binding.
    mat.uniforms.uReflectTex.value = reflectionTex;
    return mat;
};
