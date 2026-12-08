import { useCallback, type MutableRefObject } from 'react';
import { previewExternalPlaybackVolume } from '../../../services/onlineMusic/externalPlayback';
import { isHifiRoute } from '../../../services/hifi/hifiPlayback';
import { hifiEngine } from '../../../services/hifi/hifiEngine';
import { selectHifiEngineConfig, useHifiSettingsStore } from '../../../stores/useHifiSettingsStore';
import { clampMediaVolume } from '../../../utils/appPlaybackHelpers';

// src/components/app/audio/useOutputGainController.ts
// Synchronizes Web Audio output gain, native element fallback volume, and live HiFi/external volume previews.

export interface OutputGainControllerParams {
    audioRef: MutableRefObject<HTMLAudioElement | null>;
    audioContextRef: MutableRefObject<AudioContext | null>;
    gainNodeRef: MutableRefObject<GainNode | null>;
    volumePreviewFrameRef: MutableRefObject<number | null>;
    pendingVolumePreviewRef: MutableRefObject<number | null>;
    isMuted: boolean;
}

/** Provides Web Audio gain synchronization and requestAnimationFrame-throttled volume previews. */
export const useOutputGainController = ({
    audioRef,
    audioContextRef,
    gainNodeRef,
    volumePreviewFrameRef,
    pendingVolumePreviewRef,
    isMuted,
}: OutputGainControllerParams) => {
    const syncOutputGain = useCallback((targetVolume: number, smoothing = 0.015) => {
        const clampedVolume = clampMediaVolume(targetVolume);

        if (gainNodeRef.current && audioContextRef.current) {
            if (smoothing <= 0) {
                gainNodeRef.current.gain.setValueAtTime(
                    clampedVolume,
                    audioContextRef.current.currentTime,
                );
            } else {
                gainNodeRef.current.gain.setTargetAtTime(
                    clampedVolume,
                    audioContextRef.current.currentTime,
                    smoothing,
                );
            }

            if (audioRef.current) {
                audioRef.current.volume = 1;
                audioRef.current.muted = false;
            }
            return;
        }

        if (audioRef.current) {
            audioRef.current.volume = clampedVolume;
            audioRef.current.muted = isMuted;
        }
    }, [audioContextRef, audioRef, gainNodeRef, isMuted]);

    const handlePreviewVolume = useCallback((val: number) => {
        pendingVolumePreviewRef.current = val;

        if (volumePreviewFrameRef.current !== null) {
            return;
        }

        volumePreviewFrameRef.current = requestAnimationFrame(() => {
            volumePreviewFrameRef.current = null;
            const nextVolume = pendingVolumePreviewRef.current;
            if (nextVolume !== null) {
                syncOutputGain(nextVolume, 0.015);
                // On HiFi with software volume the drag is heard from mpv; the engine skips a config it already has.
                const hifiSettings = useHifiSettingsStore.getState();
                if (isHifiRoute() && hifiSettings.softwareVolume) {
                    void hifiEngine.configure(selectHifiEngineConfig(hifiSettings, nextVolume, isMuted));
                }
                previewExternalPlaybackVolume(nextVolume);
            }
        });
    }, [isMuted, pendingVolumePreviewRef, syncOutputGain, volumePreviewFrameRef]);

    return { syncOutputGain, handlePreviewVolume };
};
