import { createKeralaRng } from './keralaSceneModel';

// src/components/visualizer/kerala/keralaPhysics.ts
// Stateful damped spring physics & aerodynamic 3D simulation for Munnar camera sway,
// floating 3D Neelakurinji blossoms, fireflies crossing valley light fog, and kinetic lyric words.

export interface SpringValue {
    x: number;
    v: number;
}

export interface FireflyPhysicsBody {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    phase: number;
    size: number;
    colorSlot: number;
    driftSign: number;
}

export interface KurinjiHeroBody {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    rx: number;
    ry: number;
    rz: number;
    wx: number;
    wy: number;
    wz: number;
    scale: number;
}

export interface WordSpringState {
    scale: SpringValue;
    lift: SpringValue;
    tilt: SpringValue;
    glow: SpringValue;
}

export const stepSpring = (
    spring: SpringValue,
    target: number,
    stiffness: number,
    damping: number,
    dt: number,
): number => {
    const safeDt = Number.isFinite(dt) ? Math.min(0.05, Math.max(0, dt)) : 0;
    const safeTarget = Number.isFinite(target) ? target : spring.x;
    if (!Number.isFinite(spring.x)) spring.x = safeTarget;
    if (!Number.isFinite(spring.v)) spring.v = 0;
    const accel = (safeTarget - spring.x) * stiffness - spring.v * damping;
    spring.v += accel * safeDt;
    spring.x += spring.v * safeDt;
    return spring.x;
};

/** Creates the 180 physics-simulated firefly bodies distributed across foreground and background light fog. */
export const createFireflySwarm = (seed: string, count = 180): FireflyPhysicsBody[] => {
    const rng = createKeralaRng(`${seed}:fireflies`);
    return Array.from({ length: count }, (_, idx) => ({
        x: (rng() - 0.5) * 44,
        y: -4.5 + rng() * 14,
        // Span Z from deep misty slopes (-38) to in front of the 3D lyric plane (+10)
        z: -38 + rng() * 48,
        vx: (rng() - 0.5) * 1.4,
        vy: (rng() - 0.5) * 0.7,
        vz: (rng() - 0.5) * 1.1,
        phase: rng() * Math.PI * 2,
        size: 0.42 + rng() * 0.78,
        colorSlot: idx % 5,
        driftSign: idx % 2 === 0 ? 1 : -1,
    }));
};

/** Creates 38 free-flying 3D Neelakurinji blossoms swirling across the mountain valley and foreground air. */
export const createKurinjiHeroSwarm = (seed: string, count = 38): KurinjiHeroBody[] => {
    const rng = createKeralaRng(`${seed}:kurinji-3d`);
    return Array.from({ length: count }, () => ({
        x: (rng() - 0.5) * 34,
        y: -5 + rng() * 15,
        z: -18 + rng() * 29,
        vx: (rng() - 0.5) * 0.9,
        vy: -0.25 + rng() * 0.35,
        vz: (rng() - 0.5) * 0.65,
        rx: rng() * Math.PI * 2,
        ry: rng() * Math.PI * 2,
        rz: rng() * Math.PI * 2,
        wx: (rng() - 0.5) * 1.4,
        wy: (rng() - 0.5) * 1.6,
        wz: (rng() - 0.5) * 1.2,
        scale: 0.28 + rng() * 0.46,
    }));
};

/** Advances firefly velocities & positions through multi-depth valley wind & thermal currents across light fog. */
export const stepFireflies = (
    swarm: FireflyPhysicsBody[],
    timeSec: number,
    dt: number,
    breeze: number,
    bass: number,
) => {
    const safeDt = Number.isFinite(dt) ? Math.min(0.05, Math.max(0, dt)) : 0;
    if (safeDt <= 0) return;
    const safeTime = Number.isFinite(timeSec) ? timeSec : 0;
    const safeBreeze = Number.isFinite(breeze) ? Math.max(0, breeze) : 0;
    const safeBass = Number.isFinite(bass) ? Math.max(0, bass) : 0;
    const drag = Math.exp(-1.15 * safeDt);
    const gust = 0.65 + safeBreeze * 1.1 + safeBass * 2.2;
    for (const b of swarm) {
        const curlX = Math.sin(b.y * 0.38 + safeTime * 1.05 + b.phase) * 2.1 * b.driftSign;
        const curlY = Math.cos(b.x * 0.25 + safeTime * 0.95 + b.phase) * 1.35 + 0.14 * gust;
        const curlZ = Math.sin(b.x * 0.22 - safeTime * 0.8 + b.phase) * 1.7;

        b.vx = (b.vx + curlX * gust * safeDt) * drag;
        b.vy = (b.vy + curlY * safeDt) * drag;
        b.vz = (b.vz + curlZ * gust * safeDt) * drag;

        b.x += b.vx * safeDt;
        b.y += b.vy * safeDt;
        b.z += b.vz * safeDt;

        // Soft valley containment wrap
        if (b.x < -24) b.x = 24;
        else if (b.x > 24) b.x = -24;
        if (b.y < -6) b.y = 10;
        else if (b.y > 11) b.y = -5;
        if (b.z < -40) b.z = 11;
        else if (b.z > 11.5) b.z = -38;
    }
};

/** Advances tumbling 3D Neelakurinji blossoms with aerodynamic buoyancy, wind torque, and angular momentum. */
export const stepKurinjiSwarm = (
    swarm: KurinjiHeroBody[],
    timeSec: number,
    dt: number,
    breeze: number,
    bass: number,
) => {
    const safeDt = Number.isFinite(dt) ? Math.min(0.05, Math.max(0, dt)) : 0;
    if (safeDt <= 0) return;
    const safeTime = Number.isFinite(timeSec) ? timeSec : 0;
    const safeBreeze = Number.isFinite(breeze) ? Math.max(0, breeze) : 0;
    const safeBass = Number.isFinite(bass) ? Math.max(0, bass) : 0;
    const linDrag = Math.exp(-0.9 * safeDt);
    const windStrength = 0.55 + safeBreeze * 0.85 + safeBass * 1.4;
    for (let i = 0; i < swarm.length; i += 1) {
        const k = swarm[i];
        if (!k) continue;
        const fx = Math.sin(safeTime * 0.72 + k.y * 0.3 + i) * 1.45 * windStrength;
        const fy = -0.18 + Math.cos(safeTime * 0.9 + k.x * 0.25) * 0.65 + safeBass * 0.8;
        const fz = Math.cos(safeTime * 0.6 + k.z * 0.22 + i) * 1.15 * windStrength;

        k.vx = (k.vx + fx * safeDt) * linDrag;
        k.vy = (k.vy + fy * safeDt) * linDrag;
        k.vz = (k.vz + fz * safeDt) * linDrag;

        k.x += k.vx * safeDt;
        k.y += k.vy * safeDt;
        k.z += k.vz * safeDt;

        k.rx += (k.wx + Math.sin(safeTime * 1.2 + i) * 0.35) * safeDt;
        k.ry += (k.wy + safeBreeze * 0.5) * safeDt;
        k.rz += (k.wz + safeBass * 0.9) * safeDt;

        if (k.x < -19) k.x = 19;
        else if (k.x > 19) k.x = -19;
        if (k.y < -6.5) k.y = 11.5;
        else if (k.y > 12) k.y = -6;
        if (k.z < -20) k.z = 12;
        else if (k.z > 12.5) k.z = -19;
    }
};
