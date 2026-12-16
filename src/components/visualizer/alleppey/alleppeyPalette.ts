import * as THREE from 'three';
import type { AlleppeyPalette } from './types';

// src/components/visualizer/alleppey/alleppeyPalette.ts
// Preset-driven cinematic color grading for Golden Hour, Monsoon Dusk, Lantern Night, and Dawn Mist.

export interface AlleppeyResolvedColors {
    preset: AlleppeyPalette;
    skyTop: string;
    skyMid: string;
    skyHorizon: string;
    skyTopHex: number;
    skyMidHex: number;
    skyHorizonHex: number;
    sunPos: [number, number, number];
    sunColorHex: number;
    sunGlowHex: number;
    sunDiscOpacity: number;
    cloudColorHex: number;
    cloudShadowHex: number;
    cloudOpacity: number;
    starOpacity: number;
    fogHex: number;
    fogDensity: number;
    ambientHex: number;
    ambientIntensity: number;
    sunLightHex: number;
    sunLightIntensity: number;
    hemiSkyHex: number;
    hemiGroundHex: number;
    waterDeepHex: number;
    waterTintHex: number;
    waterSpecularHex: number;
    shoreOcclusionHex: number;
    palmHex: number;
    foliageHex: number;
    foliageHighlightHex: number;
    houseWallHex: number;
    houseRoofHex: number;
    houseWoodHex: number;
    boatWoodHex: number;
    boatThatchHex: number;
    lanternHex: number;
    rainHex: number;
    rainDefaultScale: number;
    fireflyOpacity: number;
    mistHex: number;
    fireflyHexes: number[];
    frameCss: string;
    accentCss: string;
    litCore: string;
    litGlow: string;
    unlitInk: string;
    completedInk: string;
    upcomingInk: string;
    mutedHud: string;
    rimOutlineCss: string;
    rippleCss: string;
    bloomStrength: number;
    bloomThreshold: number;
    exposure: number;
}

const PRESETS: Record<AlleppeyPalette, Omit<AlleppeyResolvedColors, 'preset'>> = {
    goldenHour: {
        skyTop: '#161b2e',
        skyMid: '#8a442d',
        skyHorizon: '#f2b165',
        skyTopHex: 0x161b2e,
        skyMidHex: 0x8a442d,
        skyHorizonHex: 0xf2b165,
        sunPos: [-18.2, 4.4, -54],
        sunColorHex: 0xffe4a8,
        sunGlowHex: 0xf59e42,
        sunDiscOpacity: 0.72,
        cloudColorHex: 0xf0a372,
        cloudShadowHex: 0x4d2a29,
        cloudOpacity: 0.56,
        starOpacity: 0.04,
        fogHex: 0x5c392a,
        fogDensity: 0.013,
        ambientHex: 0xffe0c2,
        ambientIntensity: 0.72,
        sunLightHex: 0xffc074,
        sunLightIntensity: 1.85,
        hemiSkyHex: 0xf5b57a,
        hemiGroundHex: 0x1c2820,
        waterDeepHex: 0x0b1d19,
        waterTintHex: 0x204237,
        waterSpecularHex: 0xffba5c,
        shoreOcclusionHex: 0x07120e,
        palmHex: 0x0c130e,
        foliageHex: 0x172b1c,
        foliageHighlightHex: 0x3b4d25,
        houseWallHex: 0xd9c2a3,
        houseRoofHex: 0x733224,
        houseWoodHex: 0x331d14,
        boatWoodHex: 0x2b170e,
        boatThatchHex: 0x6b4b2a,
        lanternHex: 0xffc15e,
        rainHex: 0xfde68a,
        rainDefaultScale: 0.14,
        fireflyOpacity: 0.35,
        mistHex: 0xe6a87c,
        fireflyHexes: [0xfde68a, 0xfdba74, 0xf59e0b, 0xfef3c7],
        frameCss: '#f5be6b',
        accentCss: '#fbbf24',
        litCore: '#fffaf0',
        litGlow: '#f59e0b',
        unlitInk: 'rgba(255, 246, 226, 0.78)',
        completedInk: 'rgba(245, 214, 168, 0.56)',
        upcomingInk: 'rgba(253, 230, 196, 0.72)',
        mutedHud: 'rgba(254, 232, 198, 0.78)',
        rimOutlineCss: 'rgba(12, 8, 6, 0.94)',
        rippleCss: 'rgba(251, 191, 36, 0.65)',
        bloomStrength: 0.28,
        bloomThreshold: 0.74,
        exposure: 1.04,
    },
    monsoon: {
        skyTop: '#0a1220',
        skyMid: '#1f2e44',
        skyHorizon: '#485d75',
        skyTopHex: 0x0a1220,
        skyMidHex: 0x1f2e44,
        skyHorizonHex: 0x485d75,
        sunPos: [9.0, 7.5, -54],
        sunColorHex: 0xb7c9db,
        sunGlowHex: 0x68829e,
        sunDiscOpacity: 0.28,
        cloudColorHex: 0x56697d,
        cloudShadowHex: 0x182334,
        cloudOpacity: 0.78,
        starOpacity: 0.02,
        fogHex: 0x243547,
        fogDensity: 0.0175,
        ambientHex: 0x9ab0c7,
        ambientIntensity: 0.75,
        sunLightHex: 0x9bb6d4,
        sunLightIntensity: 1.1,
        hemiSkyHex: 0x708aa6,
        hemiGroundHex: 0x10221f,
        waterDeepHex: 0x061317,
        waterTintHex: 0x1a3940,
        waterSpecularHex: 0xa4c3d4,
        shoreOcclusionHex: 0x040d10,
        palmHex: 0x081312,
        foliageHex: 0x132b24,
        foliageHighlightHex: 0x244a3c,
        houseWallHex: 0xadb4b8,
        houseRoofHex: 0x4f2e2b,
        houseWoodHex: 0x241714,
        boatWoodHex: 0x1f1411,
        boatThatchHex: 0x4d3f2e,
        lanternHex: 0xffb347,
        rainHex: 0xa7c5db,
        rainDefaultScale: 1.0,
        fireflyOpacity: 0.42,
        mistHex: 0x7e96ab,
        fireflyHexes: [0xfde68a, 0x93c5fd, 0x5eead4, 0xfbbf24],
        frameCss: '#d9a45b',
        accentCss: '#fbbf24',
        litCore: '#f8fafc',
        litGlow: '#f59e0b',
        unlitInk: 'rgba(226, 232, 240, 0.56)',
        completedInk: 'rgba(203, 213, 225, 0.40)',
        upcomingInk: 'rgba(226, 232, 240, 0.55)',
        mutedHud: 'rgba(203, 213, 225, 0.74)',
        rimOutlineCss: 'rgba(6, 12, 20, 0.9)',
        rippleCss: 'rgba(147, 197, 253, 0.55)',
        bloomStrength: 0.42,
        bloomThreshold: 0.62,
        exposure: 1.04,
    },
    lantern: {
        skyTop: '#020612',
        skyMid: '#08152c',
        skyHorizon: '#162d4d',
        skyTopHex: 0x020612,
        skyMidHex: 0x08152c,
        skyHorizonHex: 0x162d4d,
        sunPos: [14.0, 12.2, -56],
        sunColorHex: 0xe2ecff,
        sunGlowHex: 0x7ca2d6,
        sunDiscOpacity: 0.85,
        cloudColorHex: 0x1a3152,
        cloudShadowHex: 0x060f1f,
        cloudOpacity: 0.42,
        starOpacity: 0.78,
        fogHex: 0x0b192d,
        fogDensity: 0.0135,
        ambientHex: 0x4c6b99,
        ambientIntensity: 0.56,
        sunLightHex: 0xa6c4eb,
        sunLightIntensity: 0.95,
        hemiSkyHex: 0x3b5985,
        hemiGroundHex: 0x060d14,
        waterDeepHex: 0x020810,
        waterTintHex: 0x0c2238,
        waterSpecularHex: 0xc2d8f0,
        shoreOcclusionHex: 0x01050a,
        palmHex: 0x040910,
        foliageHex: 0x09161b,
        foliageHighlightHex: 0x162e36,
        houseWallHex: 0x7e838f,
        houseRoofHex: 0x331f24,
        houseWoodHex: 0x1c1210,
        boatWoodHex: 0x18100d,
        boatThatchHex: 0x38281c,
        lanternHex: 0xffba49,
        rainHex: 0x94b8de,
        rainDefaultScale: 0.18,
        fireflyOpacity: 1.0,
        mistHex: 0x4b6e96,
        fireflyHexes: [0xfef08a, 0xfbbf24, 0xf97316, 0xa7f3d0],
        frameCss: '#f5b95b',
        accentCss: '#fbbf24',
        litCore: '#fffbeb',
        litGlow: '#f59e0b',
        unlitInk: 'rgba(241, 245, 249, 0.52)',
        completedInk: 'rgba(203, 213, 225, 0.36)',
        upcomingInk: 'rgba(226, 232, 240, 0.54)',
        mutedHud: 'rgba(226, 232, 240, 0.72)',
        rimOutlineCss: 'rgba(2, 6, 18, 0.94)',
        rippleCss: 'rgba(251, 191, 36, 0.62)',
        bloomStrength: 0.54,
        bloomThreshold: 0.56,
        exposure: 1.05,
    },
    dawn: {
        skyTop: '#243a47',
        skyMid: '#687f85',
        skyHorizon: '#f2ccaf',
        skyTopHex: 0x243a47,
        skyMidHex: 0x687f85,
        skyHorizonHex: 0xf2ccaf,
        sunPos: [18.2, 4.8, -54],
        sunColorHex: 0xffe6cc,
        sunGlowHex: 0xf2b591,
        sunDiscOpacity: 0.68,
        cloudColorHex: 0xf5d4bd,
        cloudShadowHex: 0x6e7d82,
        cloudOpacity: 0.52,
        starOpacity: 0.0,
        fogHex: 0x7c908b,
        fogDensity: 0.018,
        ambientHex: 0xe6ded1,
        ambientIntensity: 0.92,
        sunLightHex: 0xffd5b0,
        sunLightIntensity: 1.45,
        hemiSkyHex: 0xe3cfc2,
        hemiGroundHex: 0x223b34,
        waterDeepHex: 0x0c211e,
        waterTintHex: 0x254f46,
        waterSpecularHex: 0xf2d1b8,
        shoreOcclusionHex: 0x081613,
        palmHex: 0x10221d,
        foliageHex: 0x1d3b31,
        foliageHighlightHex: 0x3c6654,
        houseWallHex: 0xe2dad0,
        houseRoofHex: 0x6d3b30,
        houseWoodHex: 0x3b261c,
        boatWoodHex: 0x302016,
        boatThatchHex: 0x755a3c,
        lanternHex: 0xffcf7d,
        rainHex: 0xcbe5dc,
        rainDefaultScale: 0.12,
        fireflyOpacity: 0.25,
        mistHex: 0xa6bcb4,
        fireflyHexes: [0xfef3c7, 0x99f6e4, 0xfde68a, 0xfed7aa],
        frameCss: '#e5b887',
        accentCss: '#f59e0b',
        litCore: '#fffdf8',
        litGlow: '#f59e0b',
        unlitInk: 'rgba(255, 250, 240, 0.80)',
        completedInk: 'rgba(241, 245, 249, 0.56)',
        upcomingInk: 'rgba(255, 247, 237, 0.72)',
        mutedHud: 'rgba(248, 250, 252, 0.82)',
        rimOutlineCss: 'rgba(10, 20, 18, 0.94)',
        rippleCss: 'rgba(153, 246, 228, 0.6)',
        bloomStrength: 0.26,
        bloomThreshold: 0.76,
        exposure: 1.0,
    },
};

const clampDaylightAdjust = (colorHex: number, isDaylight: boolean): number => {
    if (!isDaylight) return colorHex;
    const c = new THREE.Color(colorHex);
    c.offsetHSL(0, -0.02, 0.04);
    return c.getHex();
};

/** Resolves complete color-grading and lighting tokens for an Alappuzha preset. */
export const resolveAlleppeyColors = (
    palette: AlleppeyPalette,
    isDaylight = false,
): AlleppeyResolvedColors => {
    const chosen = Object.prototype.hasOwnProperty.call(PRESETS, palette)
        ? PRESETS[palette]
        : PRESETS.goldenHour;
    return {
        ...chosen,
        preset: palette,
        skyTopHex: clampDaylightAdjust(chosen.skyTopHex, isDaylight),
        skyMidHex: clampDaylightAdjust(chosen.skyMidHex, isDaylight),
        skyHorizonHex: clampDaylightAdjust(chosen.skyHorizonHex, isDaylight),
        fogHex: clampDaylightAdjust(chosen.fogHex, isDaylight),
    };
};
