// Settings common to both Playwright configs.
const out = process.env.QUALITY_REPORT_DIR || '.quality/adhoc';

// Root cause of the old timeouts: Playwright's default headless shell draws WebGL in software
// (SwiftShader). The game then ran at ~23 fps, ~10 fps with a modal open, and every step that waits
// for a frame crawled. The full Chromium build (`channel: 'chromium'`) uses the GPU: 60 fps.
//
// QUALITY_NO_GPU=1 is for machines without one. Interaction tests then switch WebGL off, so Phaser
// falls back to its Canvas renderer (60 fps on CPU). The production smoke test keeps WebGL either
// way, so the renderer players get is still exercised.
const noGpu = Boolean(process.env.QUALITY_NO_GPU);

export function sharedConfig({testDir, name, port, serverArgs, canvasWithoutGpu = false}) {
    const browser = !noGpu ? {channel: 'chromium'}
        : canvasWithoutGpu ? {launchOptions: {args: ['--disable-webgl']}} : {};
    const url = `http://localhost:${port}`;
    return {
        testDir,
        timeout: 30_000,
        workers: 1,
        retries: 0,        // a flaky test is a failing test
        forbidOnly: true,
        outputDir: `${out}/${name}-artifacts`,
        reporter: [
            ['list'],
            ['html', {outputFolder: `${out}/${name}-html`, open: 'never'}],
            ['json', {outputFile: `${out}/${name}.json`}],
        ],
        use: {...browser, baseURL: url, viewport: {width: 1024, height: 768}, trace: 'retain-on-failure'},
        // Always start our own server: reusing one could silently test another checkout.
        webServer: {
            command: `node node_modules/vite/bin/vite.js ${serverArgs} --port ${port} --strictPort`,
            url,
            reuseExistingServer: false,
        },
    };
}
