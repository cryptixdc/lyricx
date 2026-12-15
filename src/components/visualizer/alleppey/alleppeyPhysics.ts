import { createKeralaRng } from '../kerala/keralaSceneModel';

// src/components/visualizer/alleppey/alleppeyPhysics.ts
// Buoyant oil-lantern wave physics, bass-triggered raindrop ripples, monsoon fireflies, and gliding lyric springs.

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
export const evaluateLagoonWaveY = (x: number, z: number, timeSec: number, bass: number): number => {
    const w1 = Math.sin(x * 0.24 + timeSec * 1.15) * 0.085;
    const w2 = Math.cos(z * 0.31 - timeSec * 0.92) * 0.065;
    const w3 = Math.sin((x + z) * 0.45 + timeSec * 1.8) * (0.03 + bass * 0.06);
    return BACKWATER_SURFACE_Y + w1 + w2 + w3;
};

export const createRainSwarm = (seed: string, count = 150): RaindropBody[] => {
    const rng = createKeralaRng(`${seed}:alleppey-rain`);
    return Array.from({ length: count }, () => ({
        x: (rng() - 0.5) * 56,
        y: BACKWATER_SURFACE_Y + rng() * 20,
        z: -34 + rng() * 38,
        vy: -(16 + rng() * 10),
        vx: -(1.8 + rng() * 1.4),
        length: 0.75 + rng() * 0.9,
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
    pool[oldestIdx] = {
        x,
        z,
        age: 0,
        maxAge,
        strength,
    };
};

export const createFloatingLanterns = (seed: string, count = 26): FloatingLanternBody[] => {
    const rng = createKeralaRng(`${seed}:alleppey-lanterns`);
    return Array.from({ length: count }, (_, idx) => {
        const x = (rng() - 0.5) * 44;
        const z = -26 + (idx / Math.max(1, count - 1)) * 28 + (rng() - 0.5) * 2.5;
        return {
            baseX: x,
            x,
            y: BACKWATER_SURFACE_Y + 0.14,
            z,
            vy: 0,
            tiltZ: 0,
            tiltX: 0,
            scale: 0.52 + rng() * 0.48,
            phase: rng() * Math.PI * 2,
            driftSpeed: (idx % 2 === 0 ? 1 : -1) * (0.14 + rng() * 0.24),
        };
    });
};

export const createBackwaterFireflies = (seed: string, count = 180): BackwaterFireflyBody[] => {
    const rng = createKeralaRng(`${seed}:alleppey-fireflies`);
    return Array.from({ length: count }, (_, idx) => ({
        x: (rng() - 0.5) * 46,
        y: BACKWATER_SURFACE_Y + 0.4 + rng() * 11,
        z: -28 + rng() * 34,
        vx: (rng() - 0.5) * 1.4,
        vy: (rng() - 0.5) * 0.7,
        vz: (rng() - 0.5) * 1.1,
        phase: rng() * Math.PI * 2,
        colorSlot: idx % 5,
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
    const rainSpeed = 0.85 + rainAmount * 0.45 + bass * 0.5;
    for (let i = 0; i < rain.length; i += 1) {
        const r = rain[i];
        r.x += r.vx * rainSpeed * safeDt;
        r.y += r.vy * rainSpeed * safeDt;
        if (r.y <= BACKWATER_SURFACE_Y) {
            if (rainAmount > 0.12 && (bassTriggered || i % 13 === 0)) {
                spawnWaterRipple(ripples, r.x, r.z, 0.38 + bass * 0.55, 2.2);
            }
            r.y = BACKWATER_SURFACE_Y + 18 + (i % 7) * 0.9;
            r.x = (((r.x + 28 + i * 3.17) % 56) - 28);
        }
    }

    if (bassTriggered && rainAmount > 0.05) {
        const hitX = Math.sin(timeSec * 3.7) * 14;
        const hitZ = -10 + Math.cos(timeSec * 2.3) * 8;
        spawnWaterRipple(ripples, hitX, hitZ, 0.85 + bass * 0.5, 2.6);
    }

    for (const w of ripples) {
        if (w.age < w.maxAge) {
            w.age += safeDt;
        }
    }

    // 2. Buoyant floating oil-lanterns gliding & bobbing on lagoon waves
    const spanX = 48;
    for (const l of lanterns) {
        const nextX = l.x + l.driftSpeed * (0.4 + waveMotion * 0.7) * safeDt;
        l.x = nextX > spanX * 0.5 ? -spanX * 0.5 : (nextX < -spanX * 0.5 ? spanX * 0.5 : nextX);
        const targetY = evaluateLagoonWaveY(l.x, l.z, timeSec, bass) + 0.14;
        const springF = (targetY - l.y) * 28 - l.vy * 5.2;
        l.vy += springF * safeDt;
        l.y += l.vy * safeDt;
        const slopeX = Math.cos(l.x * 0.24 + timeSec * 1.15) * 0.12 * waveMotion;
        const slopeZ = Math.sin(l.z * 0.31 - timeSec * 0.92) * 0.1 * waveMotion;
        l.tiltZ += (slopeX - l.tiltZ) * Math.min(1, safeDt * 6);
        l.tiltX += (slopeZ - l.tiltX) * Math.min(1, safeDt * 6);
    }

    // 3. Drifting silhouetted Kettuvallam Kerala houseboat
    houseboat.x += houseboat.speed * (0.45 + waveMotion * 0.65) * safeDt;
    if (houseboat.x > 26) houseboat.x = -26;
    const hWaveY = evaluateLagoonWaveY(houseboat.x, houseboat.z, timeSec, bass * 0.6);
    houseboat.y = hWaveY + 0.12;
    houseboat.roll = Math.sin(timeSec * 0.9 + houseboat.bobPhase) * 0.035 * waveMotion;
    houseboat.pitch = Math.cos(timeSec * 0.72 + houseboat.bobPhase) * 0.018 * waveMotion;

    // 4. Monsoon night golden & emerald fireflies
    const drag = Math.exp(-1.1 * safeDt);
    const gust = 0.75 + waveMotion * 1.1 + bass * 2.1;
    for (const f of fireflies) {
        const curlX = Math.sin(f.y * 0.4 + timeSec * 1.1 + f.phase) * 2.1 * f.sign;
        const curlY = Math.cos(f.x * 0.28 + timeSec * 0.95 + f.phase) * 1.3 + 0.12 * gust;
        const curlZ = Math.sin(f.x * 0.24 - timeSec * 0.8 + f.phase) * 1.7;
        f.vx = (f.vx + curlX * gust * safeDt) * drag;
        f.vy = (f.vy + curlY * safeDt) * drag;
        f.vz = (f.vz + curlZ * safeDt) * drag;
        f.x += f.vx * safeDt;
        f.y += f.vy * safeDt;
        f.z += f.vz * safeDt;
        if (f.x < -23) f.x = 23; else if (f.x > 23) f.x = -23;
        if (f.y < BACKWATER_SURFACE_Y + 0.25) f.y = BACKWATER_SURFACE_Y + 0.35;
        else if (f.y > 9.5) f.y = BACKWATER_SURFACE_Y + 0.8;
        if (f.z < -28) f.z = 8; else if (f.z > 8.5) f.z = -27;
    }
};
