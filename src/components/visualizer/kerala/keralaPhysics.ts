import { createKeralaRng } from './keralaSceneModel';

// src/components/visualizer/kerala/keralaPhysics.ts
// Stateful damped spring physics & aerodynamic 3D simulation for Munnar camera sway,
// floating 3D Neelakurinji blossoms, fireflies crossing valley light fog, shooting Line Stars,
// and 6-DOF kinetic 3D lyric word nodes.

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
    isBokehForeground: boolean;
}

export interface ShootingLineStarBody {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    length: number;
    life: number;
    maxLife: number;
    phase: number;
}

export interface WordSpringState {
    scale: SpringValue;
    lift: SpringValue;
    zPush: SpringValue;
    tiltX: SpringValue;
    tiltY: SpringValue;
    tiltZ: SpringValue;
    glow: SpringValue;
    starScale: SpringValue;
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

/** Creates physics-simulated firefly bodies distributed across background god-rays and foreground air. */
export const createFireflySwarm = (seed: string, count = 240): FireflyPhysicsBody[] => {
    const rng = createKeralaRng(`${seed}:fireflies`);
    return Array.from({ length: count }, (_, idx) => ({
        x: (rng() - 0.5) * 48,
        y: -5 + rng() * 16,
        z: -42 + rng() * 54,
        vx: (rng() - 0.5) * 1.5,
        vy: (rng() - 0.5) * 0.8,
        vz: (rng() - 0.5) * 1.2,
        phase: rng() * Math.PI * 2,
        size: 0.45 + rng() * 0.88,
        colorSlot: idx % 5,
        driftSign: idx % 2 === 0 ? 1 : -1,
    }));
};

/** Creates free-flying 3D Neelakurinji blossoms swirling across mid-valley light fog and foreground bokeh space. */
export const createKurinjiHeroSwarm = (seed: string, count = 76): KurinjiHeroBody[] => {
    const rng = createKeralaRng(`${seed}:kurinji-3d`);
    return Array.from({ length: count }, (_, idx) => {
        const isBokehForeground = idx >= count - 18;
        const sideSign = idx % 2 === 0 ? 1 : -1;
        // Keep foreground close-ups framed gracefully along side & lower valley edges so center lyrics stay clear
        const xPos = isBokehForeground ? sideSign * (7.2 + rng() * 6.8) : (rng() - 0.5) * 36;
        const yPos = isBokehForeground ? (-5.2 + rng() * 12) : (-5.5 + rng() * 16);
        return {
            x: xPos,
            y: yPos,
            z: isBokehForeground ? (5.2 + rng() * 4.4) : (-20 + rng() * 25),
            vx: (rng() - 0.5) * (isBokehForeground ? 0.85 : 0.9),
            vy: -0.22 + rng() * 0.35,
            vz: (rng() - 0.5) * 0.55,
            rx: rng() * Math.PI * 2,
            ry: rng() * Math.PI * 2,
            rz: rng() * Math.PI * 2,
            wx: (rng() - 0.5) * 1.5,
            wy: (rng() - 0.5) * 1.7,
            wz: (rng() - 0.5) * 1.3,
            scale: isBokehForeground ? (0.36 + rng() * 0.32) : (0.32 + rng() * 0.44),
            isBokehForeground,
        };
    });
};

/** Creates deterministic Verci-inspired sky shooting line-stars streaking above the Western Ghats ridges. */
export const createShootingStars = (seed: string, count = 12): ShootingLineStarBody[] => {
    const rng = createKeralaRng(`${seed}:line-stars`);
    return Array.from({ length: count }, (_, idx) => ({
        x: (rng() - 0.5) * 72,
        y: 6 + rng() * 14,
        z: -56 + rng() * 34,
        vx: (idx % 2 === 0 ? 1 : -1) * (10 + rng() * 14),
        vy: -(3 + rng() * 4.5),
        vz: 1.5 + rng() * 2.5,
        length: 4.5 + rng() * 5.5,
        life: rng() * 4.5,
        maxLife: 2.8 + rng() * 3.2,
        phase: rng() * Math.PI * 2,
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
    const drag = Math.exp(-1.12 * safeDt);
    const gust = 0.72 + safeBreeze * 1.2 + safeBass * 2.4;
    for (const b of swarm) {
        const curlX = Math.sin(b.y * 0.36 + safeTime * 1.1 + b.phase) * 2.25 * b.driftSign;
        const curlY = Math.cos(b.x * 0.25 + safeTime * 0.98 + b.phase) * 1.45 + 0.16 * gust;
        const curlZ = Math.sin(b.x * 0.22 - safeTime * 0.85 + b.phase) * 1.85;

        b.vx = (b.vx + curlX * gust * safeDt) * drag;
        b.vy = (b.vy + curlY * safeDt) * drag;
        b.vz = (b.vz + curlZ * gust * safeDt) * drag;

        b.x += b.vx * safeDt;
        b.y += b.vy * safeDt;
        b.z += b.vz * safeDt;

        if (b.x < -25) b.x = 25;
        else if (b.x > 25) b.x = -25;
        if (b.y < -6) b.y = 11;
        else if (b.y > 11.5) b.y = -5.5;
        if (b.z < -42) b.z = 12;
        else if (b.z > 13) b.z = -40;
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
    const linDrag = Math.exp(-0.88 * safeDt);
    const windStrength = 0.65 + safeBreeze * 0.95 + safeBass * 1.5;
    for (let i = 0; i < swarm.length; i += 1) {
        const k = swarm[i];
        const fx = Math.sin(safeTime * 0.78 + k.y * 0.3 + i) * 1.55 * windStrength;
        const fy = -0.16 + Math.cos(safeTime * 0.95 + k.x * 0.25) * 0.7 + safeBass * 0.85;
        const fz = Math.cos(safeTime * 0.64 + k.z * 0.22 + i) * 1.2 * windStrength;

        k.vx = (k.vx + fx * safeDt) * linDrag;
        k.vy = (k.vy + fy * safeDt) * linDrag;
        k.vz = (k.vz + fz * safeDt) * linDrag;

        k.x += k.vx * safeDt;
        k.y += k.vy * safeDt;
        k.z += k.vz * safeDt;

        k.rx += (k.wx + Math.sin(safeTime * 1.25 + i) * 0.4) * safeDt;
        k.ry += (k.wy + safeBreeze * 0.55) * safeDt;
        k.rz += (k.wz + safeBass * 0.95) * safeDt;

        const maxX = k.isBokehForeground ? 14.5 : 20;
        const minZ = k.isBokehForeground ? 5.0 : -20;
        const maxZ = k.isBokehForeground ? 9.8 : 6;
        if (k.x < -maxX) k.x = maxX;
        else if (k.x > maxX) k.x = -maxX;
        if (k.isBokehForeground && Math.abs(k.x) < 6.4 && k.y > -2.0 && k.y < 5.0) {
            k.vx += (k.x >= 0 ? 1 : -1) * 4.5 * safeDt;
        }
        if (k.y < -6.5) k.y = 11.5;
        else if (k.y > 12) k.y = -6;
        if (k.z < minZ) k.z = maxZ;
        else if (k.z > maxZ) k.z = minZ;
    }
};

/** Advances diagonal 3D Verci-inspired sky shooting line-stars across upper ridges. */
export const stepShootingStars = (
    stars: ShootingLineStarBody[],
    dt: number,
    bass: number,
) => {
    const safeDt = Number.isFinite(dt) ? Math.min(0.05, Math.max(0, dt)) : 0;
    if (safeDt <= 0) return;
    const speedBoost = 1 + (Number.isFinite(bass) ? Math.max(0, bass) * 0.65 : 0);
    for (let i = 0; i < stars.length; i += 1) {
        const s = stars[i];
        s.life += safeDt;
        s.x += s.vx * speedBoost * safeDt;
        s.y += s.vy * speedBoost * safeDt;
        s.z += s.vz * speedBoost * safeDt;
        if (s.life >= s.maxLife || s.y < -4 || Math.abs(s.x) > 48) {
            s.life = 0;
            s.x = (s.vx > 0 ? -1 : 1) * (16 + (i * 7) % 22);
            s.y = 8.5 + (i % 5) * 2.1;
            s.z = -56 + (i % 4) * 9;
        }
    }
};
