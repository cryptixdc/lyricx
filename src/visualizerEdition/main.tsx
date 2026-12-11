import React from 'react';
import ReactDOM from 'react-dom/client';
import { Buffer } from 'buffer';
import { installGlobalVisualizerFrameRateLimiter } from '../utils/frameRateLimiter';
import { ensureMalayalamFontsLoaded } from '../utils/malayalamFonts';
import { installNativeDragGuard } from '../utils/nativeDragGuard';
import '../i18n/config';
import '../index.css';
import '../stores/useMotionSettingsStore';
import VisualizerEditionApp from './VisualizerEditionApp';

// src/visualizerEdition/main.tsx
// Entry point for the standalone Spotify-driven LYRICX Visualizer Edition.

(globalThis as typeof globalThis & { Buffer: typeof Buffer }).Buffer = Buffer;

installGlobalVisualizerFrameRateLimiter();
installNativeDragGuard();
void ensureMalayalamFontsLoaded();

const rootElement = document.getElementById('root');
if (!rootElement) {
    throw new Error('Could not find root element for LyricXY Visualizer');
}

ReactDOM.createRoot(rootElement).render(
    <React.StrictMode>
        <VisualizerEditionApp />
    </React.StrictMode>,
);
