import React from 'react';
import {
    BatteryCharging,
    CheckCircle2,
    AlertCircle,
    MonitorSmartphone,
    Shield,
    Sparkles,
    SunDim,
} from 'lucide-react';
import type { AodBatteryState, AodConfig, AodFace } from './aodModel';
import type { NativeAodCapabilities } from '../nativeBridge';

// src/mobile/aod/AodSetupPanel.tsx
// Interactive hardware permission checklist, automation rules, and face setup for OLED AOD.

interface AodSetupPanelProps {
    config: AodConfig;
    battery: AodBatteryState;
    capabilities: NativeAodCapabilities;
    syncFilter: string;
    onSyncFilterChange: (filter: string) => void;
    onConfigChange: (patch: Partial<AodConfig>) => void;
    onRequestAudioPerm: () => void;
    onRequestListenerPerm: () => void;
    onOpenDreamSettings: () => void;
    onLaunchAod: () => void;
}

const FACES: { id: AodFace; label: string; hint: string }[] = [
    { id: 'crt', label: 'Phosphor CRT', hint: 'Monospace green scan telemetry' },
    { id: 'oled', label: 'Pure OLED', hint: 'Minimal high-contrast typography' },
    { id: 'orbit', label: 'Orbital Ring', hint: 'Clock + spatial frequency beacon' },
];

const ORBIT_INTERVALS = [30, 45, 60] as const;

const AodSetupPanel: React.FC<AodSetupPanelProps> = ({
    config,
    battery,
    capabilities,
    syncFilter,
    onSyncFilterChange,
    onConfigChange,
    onRequestAudioPerm,
    onRequestListenerPerm,
    onOpenDreamSettings,
    onLaunchAod,
}) => {
    const brightnessPct = Math.round(config.brightness * 100);

    return (
        <div className="space-y-4 pb-28">
            <div className="rounded-2xl border border-emerald-400/25 bg-gradient-to-br from-emerald-500/12 via-zinc-950 to-cyan-500/10 p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                    <div>
                        <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-emerald-300">
                            Hardware OLED Standby
                        </p>
                        <h2 className="text-lg font-bold tracking-tight text-white">
                            Always-On Display Setup
                        </h2>
                    </div>
                    <button
                        type="button"
                        onClick={onLaunchAod}
                        className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-bold shadow-lg shadow-emerald-500/20"
                    >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Launch AOD</span>
                    </button>
                </div>
                <p className="text-xs text-zinc-300 leading-relaxed">
                    Runs on a pure <code className="text-emerald-300">#000000</code> canvas with a ±6px Lissajous burn-in orbit, lockscreen stay-awake flags, and automatic proximity pocket blackout.
                </p>
                <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400 pt-1 border-t border-white/10">
                    <span>BATTERY: {battery.levelPct}% {battery.charging ? '· CHARGING' : ''}</span>
                    <span>CUTOFF: {config.batteryCutoffPct}%</span>
                </div>
            </div>

            <section className="rounded-2xl border border-white/10 bg-zinc-900/65 p-4 space-y-3">
                <h3 className="text-[11px] uppercase tracking-[0.16em] font-semibold text-zinc-400">
                    1. Hardware Permissions
                </h3>

                <div className="flex items-center justify-between gap-3 py-1.5">
                    <div className="min-w-0">
                        <p className="text-sm font-medium text-white">External App Sync (Notification Access)</p>
                        <p className="text-xs text-zinc-400">Read active track metadata from background music players</p>
                    </div>
                    {capabilities.hasNotificationListener ? (
                        <span className="inline-flex items-center gap-1 text-xs text-emerald-400 shrink-0">
                            <CheckCircle2 className="w-4 h-4" /> Enabled
                        </span>
                    ) : (
                        <button
                            type="button"
                            onClick={onRequestListenerPerm}
                            className="shrink-0 px-3 py-1.5 rounded-lg border border-cyan-400/40 bg-cyan-500/10 text-cyan-300 text-xs font-semibold"
                        >
                            Grant
                        </button>
                    )}
                </div>

                <div className="flex items-center justify-between gap-3 py-1.5 border-t border-white/5">
                    <div className="min-w-0">
                        <p className="text-sm font-medium text-white">Local Hi-Fi Storage Permission</p>
                        <p className="text-xs text-zinc-400">Scan on-device FLAC / MP3 / M4A &amp; offline LRC files</p>
                    </div>
                    {capabilities.hasAudioPermission ? (
                        <span className="inline-flex items-center gap-1 text-xs text-emerald-400 shrink-0">
                            <CheckCircle2 className="w-4 h-4" /> Granted
                        </span>
                    ) : (
                        <button
                            type="button"
                            onClick={onRequestAudioPerm}
                            className="shrink-0 px-3 py-1.5 rounded-lg border border-violet-400/40 bg-violet-500/10 text-violet-300 text-xs font-semibold"
                        >
                            Allow
                        </button>
                    )}
                </div>

                <div className="flex items-center justify-between gap-3 py-1.5 border-t border-white/5">
                    <div className="min-w-0">
                        <p className="text-sm font-medium text-white">Android System Screen Saver (DreamService)</p>
                        <p className="text-xs text-zinc-400">Pick LyricXY Ambient Lyrics in Display → Screen Saver when docked</p>
                    </div>
                    <button
                        type="button"
                        onClick={onOpenDreamSettings}
                        className="shrink-0 px-3 py-1.5 rounded-lg border border-white/15 bg-white/5 text-zinc-200 text-xs font-semibold"
                    >
                        System Setup
                    </button>
                </div>

                {!capabilities.available && (
                    <div className="flex items-center gap-2 rounded-xl bg-amber-500/10 border border-amber-400/25 px-3 py-2 text-[11px] text-amber-200">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>Running in browser preview: Web Wake Lock API &amp; simulated sensors are active.</span>
                    </div>
                )}
                <div className="border-t border-white/5 pt-3 flex items-center justify-between gap-3">
                    <span className="text-xs text-zinc-300">External app listener scope</span>
                    <div className="flex gap-1.5">
                        {[
                            { id: 'all', label: 'All Players' },
                            { id: 'major', label: 'Major Streaming Apps' },
                        ].map(item => (
                            <button
                                key={item.id}
                                type="button"
                                onClick={() => onSyncFilterChange(item.id)}
                                className={`px-2.5 py-1 rounded-lg text-xs border ${
                                    syncFilter === item.id
                                        ? 'border-cyan-400/70 bg-cyan-500/15 text-cyan-300'
                                        : 'border-white/10 text-zinc-400'
                                }`}
                            >
                                {item.label}
                            </button>
                        ))}
                    </div>
                </div>
            </section>

            <section className="rounded-2xl border border-white/10 bg-zinc-900/65 p-4 space-y-3">
                <h3 className="text-[11px] uppercase tracking-[0.16em] font-semibold text-zinc-400">
                    2. OLED AOD Face
                </h3>
                <div className="grid grid-cols-3 gap-2">
                    {FACES.map(face => {
                        const active = config.face === face.id;
                        return (
                            <button
                                key={face.id}
                                type="button"
                                onClick={() => onConfigChange({ face: face.id })}
                                className={`p-2.5 rounded-xl border text-left transition-colors ${
                                    active
                                        ? 'border-emerald-400/70 bg-emerald-500/15 text-white'
                                        : 'border-white/10 bg-white/[0.03] text-zinc-300'
                                }`}
                            >
                                <p className="text-xs font-semibold">{face.label}</p>
                                <p className="text-[10px] text-zinc-400 mt-0.5 leading-tight">{face.hint}</p>
                            </button>
                        );
                    })}
                </div>
            </section>

            <section className="rounded-2xl border border-white/10 bg-zinc-900/65 p-4 space-y-3.5">
                <h3 className="text-[11px] uppercase tracking-[0.16em] font-semibold text-zinc-400">
                    3. Triggers &amp; Burn-In Guards
                </h3>

                <label className="flex items-center justify-between gap-3 cursor-pointer">
                    <span className="flex items-center gap-2 text-sm text-white">
                        <BatteryCharging className="w-4 h-4 text-emerald-400" />
                        Auto-enter AOD when charging
                    </span>
                    <input
                        type="checkbox"
                        checked={config.autoOnCharging}
                        onChange={(e) => onConfigChange({ autoOnCharging: e.target.checked })}
                        className="w-4 h-4 accent-emerald-400"
                    />
                </label>

                <label className="flex items-center justify-between gap-3 cursor-pointer border-t border-white/5 pt-3">
                    <span className="flex items-center gap-2 text-sm text-white">
                        <Shield className="w-4 h-4 text-cyan-400" />
                        Pocket proximity blackout shield
                    </span>
                    <input
                        type="checkbox"
                        checked={config.pocketShield}
                        onChange={(e) => onConfigChange({ pocketShield: e.target.checked })}
                        className="w-4 h-4 accent-cyan-400"
                    />
                </label>

                <label className="flex items-center justify-between gap-3 cursor-pointer border-t border-white/5 pt-3">
                    <span className="flex items-center gap-2 text-sm text-white">
                        <MonitorSmartphone className="w-4 h-4 text-violet-400" />
                        Show above Android lockscreen
                    </span>
                    <input
                        type="checkbox"
                        checked={config.showOverLockscreen}
                        onChange={(e) => onConfigChange({ showOverLockscreen: e.target.checked })}
                        className="w-4 h-4 accent-violet-400"
                    />
                </label>

                <div className="border-t border-white/5 pt-3 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-1.5 text-zinc-300">
                            <SunDim className="w-4 h-4" /> AOD Brightness Floor
                        </span>
                        <span className="font-mono text-emerald-300">{brightnessPct}%</span>
                    </div>
                    <input
                        type="range"
                        min={2}
                        max={45}
                        value={brightnessPct}
                        onChange={(e) => onConfigChange({ brightness: Number(e.target.value) / 100 })}
                        className="w-full accent-emerald-400"
                    />
                </div>

                <div className="border-t border-white/5 pt-3 flex items-center justify-between gap-3">
                    <span className="text-xs text-zinc-300">Pixel-orbit shift interval</span>
                    <div className="flex gap-1.5">
                        {ORBIT_INTERVALS.map(sec => (
                            <button
                                key={sec}
                                type="button"
                                onClick={() => onConfigChange({ orbitIntervalSec: sec })}
                                className={`px-2.5 py-1 rounded-lg text-xs font-mono border ${
                                    config.orbitIntervalSec === sec
                                        ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-300'
                                        : 'border-white/10 text-zinc-400'
                                }`}
                            >
                                {sec}s
                            </button>
                        ))}
                    </div>
                </div>
            </section>
        </div>
    );
};

export default AodSetupPanel;
