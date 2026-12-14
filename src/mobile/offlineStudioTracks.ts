import type { VisualizerMode } from '../types';
import type { LocalMobileTrack } from './nativeBridge';

// src/mobile/offlineStudioTracks.ts
// Bundled zero-network lossless studio demo tracks and synced word-timed LRC scripts for offline verification & stage preview.

export interface OfflineStudioTrack extends LocalMobileTrack {
    recommendedMode: VisualizerMode;
    lrcText: string;
}

export const OFFLINE_STUDIO_TRACKS: OfflineStudioTrack[] = [
    {
        id: 'offline-neon-overdrive',
        title: 'Neon Overdrive (Studio Mix)',
        artist: 'LyricXY Synth Labs',
        album: 'Gas-Tube Session',
        durationSec: 65,
        uri: './offline-pack/neon-overdrive.wav',
        recommendedMode: 'neon',
        lrcText: [
            '[00:00.00]<00:00.00>Electric <00:00.60>neon <00:01.20>tubes <00:01.80>ignite <00:02.40>in <00:03.00>the <00:03.60>dark',
            '[00:04.40]<00:04.40>Additive <00:05.10>laser <00:05.80>beams <00:06.50>cut <00:07.10>across <00:07.80>the <00:08.40>stage',
            '[00:09.20]<00:09.20>LyricXY <00:10.00>pulse <00:10.70>locks <00:11.30>every <00:12.00>transient <00:12.80>peak',
            '[00:13.80]<00:13.80>Twenty <00:14.40>one <00:15.00>visualizers <00:15.80>glowing <00:16.50>at <00:17.20>sixty <00:17.90>frames',
            '[00:18.80]<00:18.80>Cyber <00:19.40>cyan <00:20.00>meets <00:20.60>hot <00:21.20>magenta <00:21.90>fire',
            '[00:23.00]<00:23.00>Built <00:23.60>for <00:24.20>Desktop <00:24.90>Hi-Fi <00:25.60>and <00:26.20>Android <00:26.90>pocket <00:27.60>stages',
        ].join('\n'),
    },
    {
        id: 'offline-fisheye-midnight',
        title: 'Fisheye Midnight (Studio Mix)',
        artist: 'LyricXY Audio Engine',
        album: 'Optic Channel CH-07',
        durationSec: 68,
        uri: './offline-pack/fisheye-midnight.wav',
        recommendedMode: 'fisheye',
        lrcText: [
            '[00:00.00]<00:00.00>Optic <00:00.60>signal <00:01.20>bends <00:01.80>the <00:02.30>midnight <00:03.00>glass',
            '[00:04.00]<00:04.00>Curved <00:04.60>spectrum <00:05.30>arcs <00:05.90>around <00:06.50>the <00:07.00>frame',
            '[00:08.00]<00:08.00>Channel <00:08.60>seven <00:09.20>locked <00:09.80>at <00:10.30>sixty <00:10.90>frames',
            '[00:12.00]<00:12.00>Every <00:12.60>syllable <00:13.30>snaps <00:13.90>with <00:14.40>kinetic <00:15.10>spring',
            '[00:16.00]<00:16.00>Prismatic <00:16.70>edges <00:17.30>glow <00:17.90>through <00:18.50>convex <00:19.20>light',
            '[00:20.00]<00:20.00>Fisheye <00:20.70>television <00:21.50>dancing <00:22.20>to <00:22.70>the <00:23.20>bass',
            '[00:24.00]<00:24.00>Hardware <00:24.70>shaders <00:25.30>tuned <00:25.90>for <00:26.50>pocket <00:27.10>stages',
            '[00:28.00]<00:28.00>No <00:28.50>lag <00:29.10>no <00:29.60>blackout <00:30.30>only <00:31.00>pure <00:31.50>signal',
        ].join('\n'),
    },
    {
        id: 'offline-neon-signal',
        title: 'Neon Signal (Phosphor Mix)',
        artist: 'LyricXY Broadcast',
        album: 'CRT Session Vol. 1',
        durationSec: 68,
        uri: './offline-pack/neon-signal.wav',
        recommendedMode: 'crt',
        lrcText: [
            '[00:00.00]<00:00.00>Cathode <00:00.70>beam <00:01.30>wakes <00:01.90>the <00:02.50>phosphor <00:03.20>tube',
            '[00:04.20]<00:04.20>Aperture <00:04.90>lines <00:05.50>trace <00:06.10>every <00:06.80>transient',
            '[00:08.20]<00:08.20>Sub <00:08.80>bass <00:09.40>pulses <00:10.10>drive <00:10.80>the <00:11.40>SMPTE <00:12.00>clock',
            '[00:13.00]<00:13.00>Twenty <00:13.60>one <00:14.20>real <00:14.80>time <00:15.50>engines <00:16.20>ready <00:16.90>offline',
            '[00:17.20]<00:17.20>Desktop <00:17.90>Visuals <00:18.60>Android <00:19.30>locked <00:20.00>as <00:20.60>one',
            '[00:22.00]<00:22.00>Pure <00:22.60>motion <00:23.30>inside <00:24.00>every <00:24.60>amber <00:25.30>frame',
        ].join('\n'),
    },
    {
        id: 'offline-ambient-drift',
        title: 'Ambient Drift (OLED Night)',
        artist: 'LyricXY Spatial Lab',
        album: 'Always-On Sessions',
        durationSec: 68,
        uri: './offline-pack/ambient-drift.wav',
        recommendedMode: 'nebbia',
        lrcText: [
            '[00:00.00]True black OLED canvas resting in the dark',
            '[00:05.00]Clock and lyrics orbiting softly pixel by pixel',
            '[00:10.00]Pocket proximity guard dims every pixel safely',
            '[00:15.00]DreamService ambient glow synchronized with ExoPlayer',
            '[00:20.00]Warm harmonic chords drifting into late night hours',
        ].join('\n'),
    },
    {
        id: 'offline-kerala-munnar',
        title: 'Munnar Mist (Tea Hills Mix)',
        artist: 'LyricXY Western Ghats Lab',
        album: 'Neelakurinji Sessions',
        durationSec: 66,
        uri: './offline-pack/munnar-mist.wav',
        recommendedMode: 'kerala',
        lrcText: [
            '[00:00.00]<00:00.00>Silver <00:00.65>mist <00:01.30>drifts <00:01.95>across <00:02.60>Munnar <00:03.30>hills',
            '[00:04.20]<00:04.20>Neelakurinji <00:05.00>blooms <00:05.70>glow <00:06.30>above <00:07.00>terraced <00:07.80>tea',
            '[00:08.80]<00:08.80>മൂന്നാർ <00:09.60>മലനിരകളിൽ <00:10.50>തണുത്ത <00:11.30>മഞ്ഞും <00:12.10>അരുവിയും',
            '[00:13.20]<00:13.20>Twenty <00:13.80>two <00:14.40>visualizers <00:15.20>including <00:16.00>Hanabi <00:16.80>and <00:17.40>Kerala',
            '[00:18.40]<00:18.40>Attukad <00:19.20>waterfalls <00:20.00>shimmer <00:20.80>on <00:21.40>twilight <00:22.20>cliffs',
            '[00:23.20]<00:23.20>Western <00:23.90>Ghats <00:24.60>evening <00:25.30>synced <00:26.00>to <00:26.70>every <00:27.40>beat',
        ].join('\n'),
    },
];
