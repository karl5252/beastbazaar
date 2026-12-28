// Browser tests against a BUILT bundle served by `vite preview`. QUALITY_DIST selects the bundle.
import {defineConfig} from '@playwright/test';
import {sharedConfig} from './tests/shared.config.js';

export default defineConfig(sharedConfig({
    testDir: './tests/production',
    name: 'production',
    port: 4173,
    serverArgs: `preview --outDir "${process.env.QUALITY_DIST || '.quality/dist'}"`,
}));
