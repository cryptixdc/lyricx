import React from 'react';
import ReactDOM from 'react-dom/client';
import { Buffer } from 'buffer';
import { installGlobalVisualizerFrameRateLimiter } from '../utils/frameRateLimiter';
import { ensureMalayalamFontsLoaded } from '../utils/malayalamFonts';
import '../i18n/config';
import '../index.css';
import '../stores/useMotionSettingsStore';
import MobileApp from './MobileApp';

// src/mobile/main.tsx
// Capacitor Android entry mounting the unified mobile player, real visualizers, and OLED AOD engine.

(globalThis as typeof globalThis & { Buffer: typeof Buffer }).Buffer = Buffer;

installGlobalVisualizerFrameRateLimiter();
void ensureMalayalamFontsLoaded();

const rootElement = document.getElementById('root');
if (!rootElement) {
    throw new Error('Could not find root element for LYRICX Mobile');
}

ReactDOM.createRoot(rootElement).render(
    <React.StrictMode>
        <MobileApp />
    </React.StrictMode>,
);
