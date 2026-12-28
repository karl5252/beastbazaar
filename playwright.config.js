// Browser tests against the Vite dev server (Test Shadow available via ?testMode).
import {defineConfig} from '@playwright/test';
import {sharedConfig} from './tests/shared.config.js';

export default defineConfig(sharedConfig({
    testDir: './tests/e2e',
    name: 'e2e',
    port: 8100,
    serverArgs: '',
    canvasWithoutGpu: true,
}));
