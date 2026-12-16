import { createKeralaRng } from '../kerala/keralaSceneModel';

// src/components/visualizer/alleppey/alleppeyPhysics.ts
// Buoyant oil-lantern wave physics, bass-triggered raindrop ripples, monsoon fireflies, and Kettuvallam drift state.

export const BACKWATER_SURFACE_Y = -2.35;
export const MAX_WATER_RIPPLES = 10;

export interface RaindropBody {
    x: number;
    y: number;
    z: number;
    vy: number;
    vx: number;
    length: number;
}

export interface WaterRippleWave {
    x: number;
    z: number;
    age: number;
    maxAge: number;
    strength: number;
}

export interface FloatingLanternBody {
    baseX: number;
    x: number;
    y: number;
    z: number;
    vy: number;
    tiltZ: number;
    tiltX: number;
    scale: number;
    phase: number;
    driftSpeed: number;
}

export interface BackwaterFireflyBody {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    phase: number;
    colorSlot: number;
    sign: number;
}

export interface HouseboatState {
    x: number;
    z: number;
    speed: number;
    bobPhase: number;
    pitch: number;
    roll: number;
    y: number;
}

/** Evaluates gentle lagoon ripple elevation so lanterns and the Kettuvallam houseboat bob organically. */
export const evaluateLagoonWaveY = (
    x: number,
    z: number,
    timeSec: number,
    bass: number,
    waveMotion = 1,
): number => {
    const scale = Math.max(0.18, waveMotion);
    const w1 = Math.sin(x * 0.28 + timeSec * 1.05) * 0.068;
    const w2 = Math.cos(z * 0.36 - timeSec * 0.86) * 0.052;
    const w3 = Math.sin((x + z) * 0.5 + timeSec * 1.75) * (0.024 + bass * 0.045);
    return BACKWATER_SURFACE_Y + (w1 + w2 + w3) * scale;
};

export const createRainSwarm = (seed: string, count = 150): RaindropBody[] => {
    const rng = createKeralaRng(`${seed}:alleppey-rain`);
    return Array.from({ length: count }, () => ({
        x: (rng() - 0.5) * 56,
        y: BACKWATER_SURFACE_Y + rng() * 20,
        z: -36 + rng() * 40,
        vy: -(16 + rng() * 10),
        vx: -(1.6 + rng() * 1.2),
        length: 0.72 + rng() * 0.85,
    }));
};

export const createRipplePool = (): WaterRippleWave[] => (
    Array.from({ length: MAX_WATER_RIPPLES }, () => ({
        x: 0,
        z: -12,
        age: 10,
        maxAge: 2.2,
        strength: 0,
    }))
);

export const spawnWaterRipple = (
    pool: WaterRippleWave[],
    x: number,
    z: number,
    strength: number,
    maxAge = 2.4,
) => {
    let oldestIdx = 0;
    let bestScore = -1;
    for (let i = 0; i < pool.length; i += 1) {
        const w = pool[i];
        const score = w.age / Math.max(0.1, w.maxAge);
        if (score > bestScore) {
            bestScore = score;
            oldestIdx = i;
        }
    }
    const slot = pool[oldestIdx];
    slot.x = x;
    slot.z = z;
    slot.age = 0;
    slot.maxAge = maxAge;
    slot.strength = strength;
};

export const createFloatingLanterns = (seed: string, count = 24): FloatingLanternBody[] => {
    const rng = createKeralaRng(`${seed}:alleppey-lanterns`);
    return Array.from({ length: count }, (_, idx) => {
        const x = (rng() - 0.5) * 26;
        const z = -28 + (idx / Math.max(1, count - 1)) * 30 + (rng() - 0.5) * 2.2;
        return {
            baseX: x,
            x,
            y: BACKWATER_SURFACE_Y + 0.14,
            z,
            vy: 0,
            tiltZ: 0,
            tiltX: 0,
            scale: 0.48 + rng() * 0.44,
            phase: rng() * Math.PI * 2,
            driftSpeed: (idx % 2 === 0 ? 1 : -1) * (0.1 + rng() * 0.2),
        };
    });
};

export const createBackwaterFireflies = (seed: string, count = 160): BackwaterFireflyBody[] => {
    const rng = createKeralaRng(`${seed}:alleppey-fireflies`);
    return Array.from({ length: count }, (_, idx) => ({
        x: (rng() - 0.5) * 44,
        y: BACKWATER_SURFACE_Y + 0.45 + rng() * 10.5,
        z: -32 + rng() * 36,
        vx: (rng() - 0.5) * 1.2,
        vy: (rng() - 0.5) * 0.65,
        vz: (rng() - 0.5) * 1.0,
        phase: rng() * Math.PI * 2,
        colorSlot: idx % 4,
        sign: idx % 2 === 0 ? 1 : -1,
    }));
};

export const stepBackwaterSimulation = (params: {
    rain: RaindropBody[];
    ripples: WaterRippleWave[];
    lanterns: FloatingLanternBody[];
    fireflies: BackwaterFireflyBody[];
    houseboat: HouseboatState;
    timeSec: number;
    dt: number;
    rainAmount: number;
    waveMotion: number;
    bass: number;
    bassTriggered: boolean;
}) => {
    const {
        rain,
        ripples,
        lanterns,
        fireflies,
        houseboat,
        timeSec,
        dt,
        rainAmount,
        waveMotion,
        bass,
        bassTriggered,
    } = params;
    const safeDt = Math.min(0.05, Math.max(0, dt));
    if (safeDt <= 0) return;

    // 1. Advance falling monsoon rain streaks & trigger water ripples on surface impact
    const rainSpeed = 0.85 + rainAmount * 0.45 + bass * 0.45;
    for (let i = 0; i < rain.length; i += 1) {
        const r = rain[i];
        r.x += r.vx * rainSpeed * safeDt;
        r.y += r.vy * rainSpeed * safeDt;
        if (r.y <= BACKWATER_SURFACE_Y) {
            if (rainAmount > 0.14 && (bassTriggered || i % 15 === 0)) {
                spawnWaterRipple(ripples, r.x * 0.48, r.z, 0.34 + bass * 0.48, 2.3);
            }
            r.y = BACKWATER_SURFACE_Y + 18 + (i % 7) * 0.9;
            r.x = (((r.x + 28 + i * 3.17) % 56) - 28);
        }
    }

    if (bassTriggered && (rainAmount > 0.05 || bass > 0.25)) {
        const hitX = Math.sin(timeSec * 3.3) * 8.5;
        const hitZ = -11 + Math.cos(timeSec * 2.1) * 7.5;
        spawnWaterRipple(ripples, hitX, hitZ, 0.72 + bass * 0.55, 2.6);
    }

    for (const w of ripples) {
        if (w.age < w.maxAge) {
            w.age += safeDt;
        }
    }

    // 2. Buoyant floating oil-lanterns gliding & bobbing on lagoon waves
    const spanX = 24;
    for (const l of lanterns) {
        const nextX = l.x + l.driftSpeed * (0.35 + waveMotion * 0.55) * safeDt;
        l.x = nextX > spanX * 0.5 ? -spanX * 0.5 : (nextX < -spanX * 0.5 ? spanX * 0.5 : nextX);
        const targetY = evaluateLagoonWaveY(l.x, l.z, timeSec, bass, waveMotion) + 0.13;
        const springF = (targetY - l.y) * 28 - l.vy * 5.2;
        l.vy += springF * safeDt;
        l.y += l.vy * safeDt;
        const slopeX = Math.cos(l.x * 0.24 + timeSec * 1.15) * 0.09 * waveMotion;
        const slopeZ = Math.sin(l.z * 0.31 - timeSec * 0.92) * 0.08 * waveMotion;
        l.tiltZ += (slopeX - l.tiltZ) * Math.min(1, safeDt * 6);
        l.tiltX += (slopeZ - l.tiltX) * Math.min(1, safeDt * 6);
    }

    // 3. Drifting primary Kettuvallam Kerala houseboat gliding peacefully along channel
    houseboat.x += houseboat.speed * (0.4 + waveMotion * 0.45) * safeDt;
    if (houseboat.x > 25) houseboat.x = -25;
    const hWaveY = evaluateLagoonWaveY(houseboat.x, houseboat.z, timeSec, bass * 0.45, waveMotion);
    houseboat.y = hWaveY + 0.1;
    houseboat.roll = Math.sin(timeSec * 0.85 + houseboat.bobPhase) * 0.026 * waveMotion;
    houseboat.pitch = Math.cos(timeSec * 0.68 + houseboat.bobPhase) * 0.014 * waveMotion;

    // 4. Serene monsoon dusk & night fireflies drifting above shoreline vegetation
    const drag = Math.exp(-1.15 * safeDt);
    const gust = 0.65 + waveMotion * 0.9 + bass * 1.65;
    for (const f of fireflies) {
        const curlX = Math.sin(f.y * 0.42 + timeSec * 0.95 + f.phase) * 1.7 * f.sign;
        const curlY = Math.cos(f.x * 0.28 + timeSec * 0.88 + f.phase) * 1.05 + 0.08 * gust;
        const curlZ = Math.sin(f.x * 0.24 - timeSec * 0.75 + f.phase) * 1.4;
        f.vx = (f.vx + curlX * gust * safeDt) * drag;
        f.vy = (f.vy + curlY * safeDt) * drag;
        f.vz = (f.vz + curlZ * safeDt) * drag;
        f.x += f.vx * safeDt;
        f.y += f.vy * safeDt;
        f.z += f.vz * safeDt;
        if (f.x < -22) f.x = 22; else if (f.x > 22) f.x = -22;
        if (f.y < BACKWATER_SURFACE_Y + 0.3) f.y = BACKWATER_SURFACE_Y + 0.4;
        else if (f.y > 9.0) f.y = BACKWATER_SURFACE_Y + 0.9;
        if (f.z < -30) f.z = 7.5; else if (f.z > 8.0) f.z = -29;
    }
};
