import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// test/unit/hifi/hifiVolumePreview.test.ts
// The volume a slider previews while it is dragged reaches mpv on the HiFi route with software volume
// on: App's handlePreviewVolume hands it to hifiEngine.configure through selectHifiEngineConfig (the
// engine skips a config it already has). Without it the drag was silent on HiFi, and only the release
// changed the level. Read from App.tsx: App cannot be mounted in a unit test.

const app = fs.readFileSync(path.resolve(__dirname, '../../../src/App.tsx'), 'utf8');
const controller = fs.readFileSync(
    path.resolve(__dirname, '../../../src/components/app/audio/useOutputGainController.ts'),
    'utf8',
);
const start = controller.indexOf('const handlePreviewVolume = useCallback(');
const preview = controller.slice(start, controller.indexOf('\n    }, [', start) + 120);

describe('App handlePreviewVolume on the HiFi route', () => {
    it('is wired from App.tsx and found in useOutputGainController', () => {
        expect(app).toMatch(/useOutputGainController\(/);
        expect(start).toBeGreaterThan(-1);
    });

    it('configures mpv with the previewed volume and the mute, only with software volume on the HiFi route', () => {
        expect(preview).toMatch(/const hifiSettings = useHifiSettingsStore\.getState\(\);/);
        expect(preview).toMatch(/if \(isHifiRoute\(\) && hifiSettings\.softwareVolume\) \{/);
        expect(preview).toMatch(/hifiEngine\.configure\(selectHifiEngineConfig\(hifiSettings, nextVolume, isMuted\)\)/);
        // The Web engine's gain still follows the drag.
        expect(preview).toMatch(/syncOutputGain\(nextVolume, 0\.015\);/);
    });

    it('reads the mute it was built with', () => {
        expect(preview).toMatch(/\}, \[[^\]]*\bisMuted\b[^\]]*\bsyncOutputGain\b[^\]]*\]\);/);
    });

    it('imports what it calls', () => {
        expect(controller).toMatch(/import \{ hifiEngine \} from '\.\.\/\.\.\/\.\.\/services\/hifi\/hifiEngine';/);
        expect(controller).toMatch(/import \{ selectHifiEngineConfig, useHifiSettingsStore \} from '\.\.\/\.\.\/\.\.\/stores\/useHifiSettingsStore';/);
    });
});
