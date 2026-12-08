import React, { useEffect, useRef, useState } from 'react';
import { BatteryCharging, Battery, EyeOff, LockOpen } from 'lucide-react';
import { useMotionValueEvent, type MotionValue } from 'framer-motion';
import type { Line } from '../../types';
import { findLatestActiveLineIndex } from '../../utils/appPlaybackHelpers';
import {
    computeLissajousOrbit,
    isAodScreenActive,
    type AodBatteryState,
    type AodConfig,
} from './aodModel';

// src/mobile/aod/AodStage.tsx
// Hardware-aware pure #000000 OLED Always-On Display overlay with anti-burn-in pixel orbit,
// proximity pocket shield, synced lyrics, and accidental-touch unlock guard.

interface AodStageProps {
    open: boolean;
    config: AodConfig;
    battery: AodBatteryState;
    isProximityNear: boolean;
    trackTitle: string;
    trackArtist: string;
    sourceLabel: string;
    playing: boolean;
    lines: Line[];
    currentTime: MotionValue<number>;
    audioPower: MotionValue<number>;
    onExit: () => void;
}

const formatClock = (date: Date): string => (
    `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
);

const AodStage: React.FC<AodStageProps> = ({
    open,
    config,
    battery,
    isProximityNear,
    trackTitle,
    trackArtist,
    sourceLabel,
    playing,
    lines,
    currentTime,
    audioPower,
    onExit,
}) => {
    const [clock, setClock] = useState(() => formatClock(new Date()));
    const [orbitStep, setOrbitStep] = useState(0);
    const [activeLineIdx, setActiveLineIdx] = useState(-1);
    const [unlockArmed, setUnlockArmed] = useState(false);
    const lastTapRef = useRef<number>(0);
    const unlockTimerRef = useRef<number | null>(null);
    const spectrumLineRef = useRef<HTMLDivElement | null>(null);

    const screenVisible = isAodScreenActive(open, config, isProximityNear, battery);

    useEffect(() => {
        if (!open) return;
        const clockTimer = window.setInterval(() => {
            setClock(formatClock(new Date()));
        }, 5000);
        const orbitTimer = window.setInterval(() => {
            setOrbitStep(step => (step + 1) % 64);
        }, config.orbitIntervalSec * 1000);
        return () => {
            window.clearInterval(clockTimer);
            window.clearInterval(orbitTimer);
        };
    }, [open, config.orbitIntervalSec]);

    useMotionValueEvent(currentTime, 'change', (sec) => {
        if (!screenVisible || !lines.length) return;
        const nextIdx = findLatestActiveLineIndex(lines, sec + 0.12);
        if (nextIdx !== activeLineIdx) {
            setActiveLineIdx(nextIdx);
        }
    });

    useMotionValueEvent(audioPower, 'change', (power) => {
        if (!screenVisible || !spectrumLineRef.current) return;
        const scale = 0.25 + Math.min(1, Math.max(0, power)) * 0.75;
        spectrumLineRef.current.style.transform = `scaleX(${scale.toFixed(3)})`;
    });

    useEffect(() => {
        return () => {
            if (unlockTimerRef.current !== null) {
                window.clearTimeout(unlockTimerRef.current);
                unlockTimerRef.current = null;
            }
        };
    }, []);

    useEffect(() => {
        if (!open || !screenVisible) return;
        const nextIdx = lines.length ? findLatestActiveLineIndex(lines, currentTime.get() + 0.12) : -1;
        setActiveLineIdx(nextIdx);
    }, [currentTime, lines, open, screenVisible]);

    if (!open) return null;

    const handleSurfaceTap = () => {
        const now = Date.now();
        if (now - lastTapRef.current < 420) {
            if (unlockTimerRef.current !== null) {
                window.clearTimeout(unlockTimerRef.current);
                unlockTimerRef.current = null;
            }
            onExit();
            return;
        }
        lastTapRef.current = now;
        setUnlockArmed(true);
        if (unlockTimerRef.current !== null) {
            window.clearTimeout(unlockTimerRef.current);
        }
        unlockTimerRef.current = window.setTimeout(() => {
            setUnlockArmed(false);
            unlockTimerRef.current = null;
        }, 1600);
    };

    if (!screenVisible) {
        return (
            <div
                onClick={handleSurfaceTap}
                className="fixed inset-0 z-[90] bg-black flex flex-col items-center justify-center p-6 select-none touch-none"
                aria-label="OLED pocket blackout active — double-tap to unlock"
            >
                <EyeOff className="w-6 h-6 text-zinc-800 mb-2" />
                <p className="text-[11px] font-mono tracking-widest text-zinc-800 uppercase">
                    {config.pocketShield && isProximityNear ? 'Pocket Shield Active' : 'Low Battery Protection'}
                </p>
                <p className="mt-2 text-[10px] font-mono tracking-wider text-zinc-900">
                    {unlockArmed ? 'Tap once more to exit AOD' : 'Double-tap to exit'}
                </p>
            </div>
        );
    }

    const offset = computeLissajousOrbit(orbitStep);
    const activeLine = activeLineIdx >= 0 ? lines[activeLineIdx] : null;
    const nextLine = activeLineIdx >= 0 && lines[activeLineIdx + 1] ? lines[activeLineIdx + 1] : null;
    const faceAccent = config.face === 'crt'
        ? '#4dff91'
        : config.face === 'orbit'
            ? '#00f5d4'
            : '#f4f7ff';

    return (
        <div
            className="fixed inset-0 z-[90] bg-black text-white flex flex-col justify-between p-6 select-none touch-none"
            style={{
                paddingTop: 'max(28px, env(safe-area-inset-top))',
                paddingBottom: 'max(28px, env(safe-area-inset-bottom))',
            }}
            onClick={handleSurfaceTap}
        >
            <div
                className="flex-1 flex flex-col items-center justify-between transition-transform duration-700"
                style={{ transform: `translate3d(${offset.x}px, ${offset.y}px, 0)` }}
            >
                <div className="w-full flex items-center justify-between text-[11px] font-mono tracking-widest text-white/40">
                    <span>ORBIT {offset.x >= 0 ? `+${offset.x}` : offset.x},{offset.y >= 0 ? `+${offset.y}` : offset.y}</span>
                    <span className="inline-flex items-center gap-1.5">
                        {battery.charging ? <BatteryCharging className="w-3.5 h-3.5 text-emerald-400" /> : <Battery className="w-3.5 h-3.5" />}
                        {battery.levelPct}%
                    </span>
                </div>

                <div className="flex flex-col items-center text-center gap-5 my-auto px-2">
                    <div
                        className="text-6xl font-bold tracking-wider tabular-nums"
                        style={{
                            color: faceAccent,
                            fontFamily: config.face === 'crt' ? 'ui-monospace, monospace' : undefined,
                            opacity: 0.9,
                        }}
                    >
                        {clock}
                    </div>

                    {config.face === 'orbit' && (
                        <div
                            className="w-16 h-16 rounded-full border border-cyan-400/45 flex items-center justify-center"
                            style={{ boxShadow: '0 0 24px rgba(0, 245, 212, 0.14)' }}
                        >
                            <div className="w-2 h-2 rounded-full bg-cyan-300" />
                        </div>
                    )}

                    <div className="space-y-2 max-w-sm">
                        <p className="text-[10px] font-mono tracking-[0.22em] uppercase" style={{ color: '#ff3cac' }}>
                            {playing ? `● ${sourceLabel}` : `❚❚ ${sourceLabel}`}
                        </p>
                        <p
                            className="text-lg font-semibold leading-snug min-h-[3.2rem] flex items-center justify-center"
                            style={{
                                color: faceAccent,
                                fontFamily: config.face === 'crt' ? 'ui-monospace, monospace' : undefined,
                            }}
                        >
                            {activeLine?.fullText || trackTitle || 'Waiting for playback…'}
                        </p>
                        {nextLine && (
                            <p className="text-xs text-white/35 line-clamp-1">
                                {nextLine.fullText}
                            </p>
                        )}
                        {trackTitle && (
                            <p className="text-[11px] uppercase tracking-[0.16em] text-white/35 pt-1">
                                {trackTitle}{trackArtist ? ` · ${trackArtist}` : ''}
                            </p>
                        )}
                    </div>

                    <div className="w-40 h-[2px] bg-white/10 rounded-full overflow-hidden">
                        <div
                            ref={spectrumLineRef}
                            className="h-full origin-center transition-transform duration-75"
                            style={{ backgroundColor: faceAccent, transform: 'scaleX(0.35)' }}
                        />
                    </div>
                </div>

                <div className="flex flex-col items-center gap-2">
                    <button
                        type="button"
                        onClick={(event) => {
                            event.stopPropagation();
                            onExit();
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full border border-white/15 bg-white/[0.04] text-[10px] font-mono tracking-[0.18em] uppercase text-white/55"
                    >
                        <LockOpen className="w-3 h-3" />
                        <span>{unlockArmed ? 'Tap Again or Press Here to Exit' : 'Double-Tap Screen to Exit AOD'}</span>
                    </button>
                </div>
            </div>
        </div>
    );
};

export default AodStage;
