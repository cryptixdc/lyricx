import './polyfills';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { installGlobalVisualizerFrameRateLimiter } from '../utils/frameRateLimiter';
import { ensureMalayalamFontsLoaded } from '../utils/malayalamFonts';
import { clearStoredStorage } from '../stores/storagePrimitives';
import '../i18n/config';
import '../index.css';
import '../stores/useMotionSettingsStore';
import MobileApp from './MobileApp';

// src/mobile/main.tsx
// Capacitor Android entry mounting the unified mobile player, real visualizers, and OLED AOD engine.

interface ErrorBoundaryState {
    hasError: boolean;
    message: string;
}

class MobileErrorBoundary extends React.Component<
    { children: React.ReactNode },
    ErrorBoundaryState
> {
    constructor(props: { children: React.ReactNode }) {
        super(props);
        this.state = { hasError: false, message: '' };
    }

    static getDerivedStateFromError(error: Error): ErrorBoundaryState {
        return {
            hasError: true,
            message: error?.message || 'Unexpected render error in LYRICX Mobile',
        };
    }

    override render() {
        if (this.state.hasError) {
            return (
                <div className="h-full w-full bg-[#070512] text-zinc-100 flex flex-col items-center justify-center p-6 text-center gap-3">
                    <h2 className="text-base font-bold text-cyan-300">LYRICX Recovery Mode</h2>
                    <p className="text-xs text-zinc-400 max-w-sm break-words">{this.state.message}</p>
                    <div className="flex gap-2 mt-2">
                        <button
                            type="button"
                            onClick={() => window.location.reload()}
                            className="px-4 py-2 rounded-xl bg-cyan-400 text-zinc-950 text-xs font-bold"
                        >
                            Reload
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                try { clearStoredStorage(); } catch { /* ignore */ }
                                window.location.reload();
                            }}
                            className="px-4 py-2 rounded-xl border border-white/20 text-zinc-200 text-xs font-semibold"
                        >
                            Reset Settings
                        </button>
                    </div>
                </div>
            );
        }
        return this.props.children;
    }
}

try {
    installGlobalVisualizerFrameRateLimiter();
} catch (error) {
    console.warn('[MobileMain] Frame limiter setup skipped:', error);
}
void ensureMalayalamFontsLoaded();

const rootElement = document.getElementById('root');
if (!rootElement) {
    throw new Error('Could not find root element for LYRICX Mobile');
}

ReactDOM.createRoot(rootElement).render(
    <React.StrictMode>
        <MobileErrorBoundary>
            <MobileApp />
        </MobileErrorBoundary>
    </React.StrictMode>,
);
