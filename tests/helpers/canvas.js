// tests/helpers/canvas.js
import {expect} from '@playwright/test';

/**
 * Click a canvas element via its DOM proxy (see src/testShadow/TestProxy.js
 * addProxy()).
 *
 * The proxy has pointer-events: none, so locator.click() can never satisfy
 * Playwright's hit test — the canvas is what's under the point, not the
 * proxy. We read the proxy's box and dispatch a raw mouse click there
 * instead, which lands on the canvas and drives Phaser's real pointerdown
 * handler. This is the whole reason click-passthrough exists: the test
 * exercises the real input path, never a shortcut that calls a gameplay
 * method directly.
 */
export async function clickCanvasElement(locator, page) {
    await locator.waitFor({state: 'visible'});

    const box = await locator.boundingBox();
    if (!box) {
        throw new Error(`Canvas proxy is not measurable: ${await locator.evaluate(n => n.outerHTML)}`);
    }

    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

/** Select a proxy by its stable action id (see addProxy's `action` param). */
export const byAction = (page, action) => page.locator(`[data-action="${action}"]`);

export const clickAction = (page, action) => clickCanvasElement(byAction(page, action), page);

/** The scene-state mirror lives directly on <body data-*> — see markScene()/setBodyState(). */
export const body = (page) => page.locator('body');

/**
 * Navigate with ?testMode and wait for the target scene to be up, using
 * the same data-scene readiness signal markScene() writes. No asset-
 * loading stage to gate on here since this kit ships no external assets —
 * a real game with a preloader would add a first wait on a progress
 * attribute before this, same idea as waiting for data-scene here.
 *
 * @param {boolean} [opts.waitForQA] - also wait for window.__qa.getState
 *   to exist (QASurface.js). Only pass this for scenes that install one —
 *   the tic-tac-toe demo doesn't, since nothing there needs it.
 */
export async function boot(page, {path = '/', scene, waitForQA = false} = {}) {
    const problems = [];
    page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
    page.on('console', (m) => {
        if (m.type() === 'error') problems.push(`console.error: ${m.text()}`);
    });

    await page.goto(`${path}?testMode`);
    if (scene) {
        try {
            await expect(body(page)).toHaveAttribute('data-scene', scene, {timeout: 10_000});
        } catch {
            throw new Error(await explainBootFailure(page, scene, problems));
        }
    }
    if (waitForQA) {
        await page.waitForFunction(() => typeof window.__qa?.getState === 'function');
    }
}

/** Turn "data-scene never appeared" into a message that says which of the usual causes it is. */
async function explainBootFailure(page, scene, problems) {
    const s = await page.evaluate(() => ({
        url: location.href,
        canvas: !!document.querySelector('canvas'),
        dataset: {...document.body.dataset},
        proxies: document.querySelectorAll('[data-action]').length,
    })).catch(() => null);

    const errors = [...new Set(problems)]
        .filter((p) => !p.includes('Texture key already in use')) // known noise: Boot starts Preloader twice
        .slice(0, 5);

    const lines = [`boot(): expected body[data-scene="${scene}"] but it never appeared.`];
    if (!s) {
        lines.push('The page could not be inspected (navigation failed). Is the dev server running on baseURL?');
    } else {
        lines.push(`url=${s.url}  canvas=${s.canvas}  body data-*=${JSON.stringify(s.dataset)}  proxies=${s.proxies}`);
        if (!s.canvas) {
            lines.push('-> No canvas: the game did not start. See the errors below.');
        } else if (s.dataset.scene && s.dataset.scene !== scene) {
            lines.push(`-> The game is running, but in scene "${s.dataset.scene}", not "${scene}".`);
        } else if (errors.length) {
            lines.push('-> The game started but threw while building the scene (errors below). A scene that throws in create() never reaches markScene().');
        } else {
            lines.push('-> The game is running with no errors, but nothing marked the scene. Either:',
                '   (a) TEST_MODE is off: run the dev server (`npm start`), not a build/preview, and open it with ?testMode; or',
                `   (b) ${scene}.create() does not end with markScene(this) (see PATCH.md step 5).`);
        }
    }
    if (errors.length) lines.push('Errors seen:', ...errors.map((e) => `   ${e}`));
    return lines.join('\n');
}
