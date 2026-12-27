// Keep your own config if it already matches this (testDir, baseURL, webServer).
import {defineConfig} from '@playwright/test';

export default defineConfig({
    testDir: './tests/e2e',
    timeout: 30_000,
    workers: 1, // one shared dev server, and window.__qa is per page anyway
    use: {baseURL: 'http://localhost:8000', viewport: {width: 1024, height: 768}},
    webServer: {command: 'npm start', url: 'http://localhost:8000', reuseExistingServer: true},
});
