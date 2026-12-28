// The built game, as a player gets it. There are no DOM proxies or window.__qa here, so this
// drives the canvas by game coordinates and judges the result from rendered pixels.

import {expect, test} from '@playwright/test';
import {clickGamePoint, settle} from '../helpers/game.js';

// Known defects (docs/TESTING.md): Preloader asks for a file that does not exist; there is no favicon.
const KNOWN_MISSING = ['assets/splash_screen_pixel.png', 'favicon.ico'];
const KNOWN_CONSOLE_404 = /favicon\.ico$/;
const KNOWN_WARNING = /menu_background_boot/;

const HUD = {x: 300, y: 15};        // brown bar, only in GameScene
const BESIDE_PANEL = {x: 100, y: 130}; // beige game background; white when the bank panel covers it

/** RGB of one screen pixel, decoded in the page to avoid an image library. */
async function pixel(page, {x, y}) {
    const png = (await page.screenshot({clip: {x, y, width: 1, height: 1}})).toString('base64');
    return page.evaluate(async (data) => {
        const img = new Image();
        img.src = `data:image/png;base64,${data}`;
        await img.decode();
        const ctx = new OffscreenCanvas(1, 1).getContext('2d');
        ctx.drawImage(img, 0, 0);
        return [...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)].join(',');
    }, png);
}

const expectPixel = (page, at, rgb, message) =>
    expect.poll(() => pixel(page, at), {message, timeout: 20_000}).toBe(rgb);

/** Collect page errors, console errors and assets that are missing from the bundle. */
function watch(page) {
    const problems = [];
    page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
    page.on('console', (m) => {
        const bad = m.type() === 'error' || /Failed to process file/.test(m.text());
        const known = KNOWN_WARNING.test(m.text()) || KNOWN_CONSOLE_404.test(m.location().url);
        if (bad && !known) problems.push(`console: ${m.text()} ${m.location().url}`);
    });
    page.on('response', (r) => {
        const url = r.url();
        if (url.startsWith('blob:')) return; // Phaser's own copy of a file already checked
        if (KNOWN_MISSING.some((f) => url.endsWith(f))) return;
        const isPage = r.request().resourceType() === 'document';
        // vite preview answers a missing file with index.html and status 200.
        const fallback = !isPage && (r.headers()['content-type'] ?? '').includes('text/html');
        if (r.status() >= 400 || fallback) problems.push(`missing asset: ${url}`);
    });
    return problems;
}

test('the built game starts, rolls, opens and closes the bank, and passes the turn', async ({page}) => {
    const problems = watch(page);
    await page.goto('/');
    await expect(page.locator('canvas')).toBeVisible();

    // The menu has no ready signal, so retry START until the game screen appears.
    await expect(async () => {
        await clickGamePoint(page, 512, 700);
        await expectPixel(page, HUD, '139,69,19', 'GameScene HUD');
    }).toPass({timeout: 20_000});
    await expectPixel(page, BESIDE_PANEL, '245,222,179', 'game background');
    const turnLabel = () => page.screenshot({clip: {x: 20, y: 20, width: 140, height: 40}});
    const turnZero = await turnLabel();

    await clickGamePoint(page, 152, 420); // ROLL
    await expect.poll(() => pixel(page, BESIDE_PANEL), {message: 'dice overlay appears'}).not.toBe('245,222,179');
    await expectPixel(page, BESIDE_PANEL, '245,222,179', 'dice overlay closes');

    await clickGamePoint(page, 632, 420); // BANK
    await expectPixel(page, BESIDE_PANEL, '255,255,255', 'bank panel opens');
    await clickGamePoint(page, 922, 99); // its close button
    await expectPixel(page, BESIDE_PANEL, '245,222,179', 'bank panel closes');

    await clickGamePoint(page, 872, 420); // END TURN
    await expect.poll(async () => (await turnLabel()).equals(turnZero), {message: 'turn number changes'}).toBe(false);

    await settle(page);
    expect(problems).toEqual([]);
});

test('test hooks are inactive in the built game, even with ?testMode', async ({page}) => {
    await page.goto('/?testMode');
    await expect(page.locator('canvas')).toBeVisible();
    await page.waitForTimeout(3000); // nothing to wait for: the hooks must stay absent
    await expect(page.locator('[data-action]')).toHaveCount(0);
    await expect(page.locator('body')).not.toHaveAttribute('data-scene', /.+/);
    expect(await page.evaluate(() => typeof window.__qa)).toBe('undefined');
});
