import { Buffer } from 'buffer';

// src/mobile/polyfills.ts
// Must execute before application bundles evaluate so older Android WebViews never fail with missing globals.

const rootGlobal = globalThis as unknown as {
    Buffer?: typeof Buffer;
    global?: unknown;
    process?: { env: Record<string, string | undefined> };
};

if (!rootGlobal.global) {
    rootGlobal.global = rootGlobal;
}
if (!rootGlobal.Buffer) {
    rootGlobal.Buffer = Buffer;
}
if (!rootGlobal.process) {
    rootGlobal.process = { env: {} };
}
