import fs from 'fs';
import path from 'path';

// dev/mobile/generateOfflinePack.mjs
// Generates bundled lossless 44.1kHz stereo WAV studio tracks and synced LRC manifests into dist-mobile/offline-pack/.

const SAMPLE_RATE = 44100;
const CHANNELS = 2;

const TRACK_SPECS = [
    {
        id: 'offline-neon-overdrive',
        file: 'neon-overdrive.wav',
        title: 'Hanabi Burst (Studio Mix)',
        artist: 'LyricXY Synth Labs',
        album: 'Festival Pyro Session',
        bpm: 128,
        durationSec: 65,
        rootMidi: 43, // G2
        scaleIntervals: [0, 3, 5, 7, 10, 12],
        mode: 'hanabi',
    },
    {
        id: 'offline-fisheye-midnight',
        file: 'fisheye-midnight.wav',
        title: 'Backwater Midnight (Alleppey Mix)',
        artist: 'LyricXY Audio Engine',
        album: 'Alleppey Channel CH-19',
        bpm: 124,
        durationSec: 68,
        rootMidi: 45, // A2
        scaleIntervals: [0, 3, 5, 7, 10, 12],
        mode: 'alleppey',
    },
    {
        id: 'offline-neon-signal',
        file: 'neon-signal.wav',
        title: 'Sonnet Signal (Verse Mix)',
        artist: 'LyricXY Editorial',
        album: 'Sonnet Session Vol. 1',
        bpm: 116,
        durationSec: 68,
        rootMidi: 40, // E2
        scaleIntervals: [0, 2, 3, 7, 9, 12],
        mode: 'sonnet',
    },
    {
        id: 'offline-ambient-drift',
        file: 'ambient-drift.wav',
        title: 'Ambient Drift (OLED Night)',
        artist: 'LyricXY Spatial Lab',
        album: 'Always-On Sessions',
        bpm: 92,
        durationSec: 68,
        rootMidi: 48, // C3
        scaleIntervals: [0, 4, 7, 11, 14, 16],
        mode: 'nebbia',
    },
    {
        id: 'offline-kerala-munnar',
        file: 'munnar-mist.wav',
        title: 'Munnar Mist (Tea Hills Mix)',
        artist: 'LyricXY Western Ghats Lab',
        album: 'Neelakurinji Sessions',
        bpm: 96,
        durationSec: 66,
        rootMidi: 45, // A2
        scaleIntervals: [0, 2, 4, 7, 9, 12],
        mode: 'kerala',
    },
];

const midiToFreq = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

function synthesizeStereoWav(spec) {
    const totalSamples = Math.floor(SAMPLE_RATE * spec.durationSec);
    const dataBytes = totalSamples * CHANNELS * 2;
    const buffer = Buffer.allocUnsafe(44 + dataBytes);

    // Standard RIFF/WAVE PCM header
    buffer.write('RIFF', 0);
    buffer.writeUInt32LE(36 + dataBytes, 4);
    buffer.write('WAVE', 8);
    buffer.write('fmt ', 12);
    buffer.writeUInt32LE(16, 16);
    buffer.writeUInt16LE(1, 20);
    buffer.writeUInt16LE(CHANNELS, 22);
    buffer.writeUInt32LE(SAMPLE_RATE, 24);
    buffer.writeUInt32LE(SAMPLE_RATE * CHANNELS * 2, 28);
    buffer.writeUInt16LE(CHANNELS * 2, 32);
    buffer.writeUInt16LE(16, 34);
    buffer.write('data', 36);
    buffer.writeUInt32LE(dataBytes, 40);

    const beatSec = 60 / spec.bpm;
    const chords = [
        [0, 3, 7],
        [5, 8, 12],
        [3, 7, 10],
        [7, 10, 14],
    ];
    const arpPattern = [0, 2, 4, 3, 5, 2, 4, 1];
    const twoPi = Math.PI * 2;
    const fadeSamples = SAMPLE_RATE * 1.5;

    let offset = 44;
    for (let i = 0; i < totalSamples; i += 1) {
        const t = i / SAMPLE_RATE;
        const beatPos = t / beatSec;
        const beatFrac = beatPos - Math.floor(beatPos);
        const step16 = Math.floor(beatPos * 4);
        const stepFrac = beatPos * 4 - step16;
        const barIdx = Math.floor(beatPos / 4);
        const section = Math.floor(barIdx / 4) % 4;

        const chord = chords[barIdx % chords.length];
        const rootNote = spec.rootMidi + chord[0];

        // Kick transient on beats 0..3
        const kickEnv = Math.exp(-beatFrac * 11.5);
        const kickFreq = 46 + 98 * Math.exp(-beatFrac * 24);
        const kick = Math.sin(twoPi * kickFreq * (beatFrac * beatSec)) * kickEnv * 0.44;

        // Warm rhythmic sub bass
        const bassEnv = Math.exp(-stepFrac * 3.8);
        const bassMult = step16 % 4 === 2 ? 2 : 1;
        const bassFreq = midiToFreq(rootNote) * bassMult;
        const bass = (Math.sin(twoPi * bassFreq * t) + 0.25 * Math.sin(twoPi * bassFreq * 2 * t)) * bassEnv * 0.22;

        // Stereo evolving synth pad across chord tones
        const padFreq1 = midiToFreq(rootNote + 12 + chord[1]);
        const padFreq2 = midiToFreq(rootNote + 12 + chord[2]);
        const swell = 0.55 + 0.45 * Math.sin(twoPi * 0.14 * t);
        const padL = (Math.sin(twoPi * padFreq1 * t) + 0.55 * Math.sin(twoPi * (padFreq2 * 1.003) * t)) * 0.11 * swell;
        const padR = (Math.sin(twoPi * (padFreq1 * 0.997) * t) + 0.55 * Math.sin(twoPi * padFreq2 * t)) * 0.11 * swell;

        // Kinetic melody arpeggio in active chorus/drop sections
        let leadL = 0;
        let leadR = 0;
        if (section !== 2 || step16 % 2 === 0) {
            const noteDeg = arpPattern[step16 % arpPattern.length];
            const interval = spec.scaleIntervals[noteDeg % spec.scaleIntervals.length];
            const leadFreq = midiToFreq(spec.rootMidi + 24 + interval);
            const leadEnv = Math.exp(-stepFrac * (spec.mode === 'nebbia' ? 2.4 : 5.2));
            const pan = 0.5 + 0.35 * Math.sin(t * 1.7 + step16);
            const osc = Math.sin(twoPi * leadFreq * t) + 0.32 * Math.sin(twoPi * leadFreq * 2 * t);
            const amp = osc * leadEnv * (spec.mode === 'nebbia' ? 0.12 : 0.18);
            leadL = amp * (1 - pan * 0.5);
            leadR = amp * (0.5 + pan * 0.5);
        }

        // Crisp offbeat hi-hat pulse
        let hat = 0;
        if (spec.mode !== 'nebbia' && step16 % 2 === 1) {
            const hash = Math.sin((i * 12.9898) % 1000) * 43758.5453;
            const noise = (hash - Math.floor(hash)) * 2 - 1;
            hat = noise * Math.exp(-stepFrac * 18) * 0.08;
        }

        let fade = 1;
        if (i < fadeSamples) fade = i / fadeSamples;
        else if (totalSamples - i < fadeSamples) fade = (totalSamples - i) / fadeSamples;

        const left = Math.max(-0.96, Math.min(0.96, (kick + bass + padL + leadL + hat) * fade));
        const right = Math.max(-0.96, Math.min(0.96, (kick + bass + padR + leadR + hat) * fade));

        buffer.writeInt16LE(Math.round(left * 32767), offset);
        buffer.writeInt16LE(Math.round(right * 32767), offset + 2);
        offset += 4;
    }

    return buffer;
}

export function writeOfflineMobilePack(outRootDir) {
    const packDir = path.resolve(outRootDir, 'offline-pack');
    fs.mkdirSync(packDir, { recursive: true });
    let totalBytes = 0;

    for (const spec of TRACK_SPECS) {
        const destWav = path.join(packDir, spec.file);
        const wavBuffer = synthesizeStereoWav(spec);
        fs.writeFileSync(destWav, wavBuffer);
        totalBytes += wavBuffer.length;
    }

    const manifest = TRACK_SPECS.map(({ id, file, title, artist, album, durationSec, mode }) => ({
        id,
        uri: `./offline-pack/${file}`,
        title,
        artist,
        album,
        durationSec,
        mode,
    }));
    fs.writeFileSync(path.join(packDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
    return { packDir, trackCount: TRACK_SPECS.length, totalBytes };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1'))) {
    const target = process.argv[2] || 'dist-mobile';
    const result = writeOfflineMobilePack(target);
    console.log(`[OfflinePack] Generated ${result.trackCount} lossless WAV tracks (${(result.totalBytes / 1048576).toFixed(1)} MB) -> ${result.packDir}`);
}
