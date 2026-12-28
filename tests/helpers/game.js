// tests/helpers/game.js
//
// Beast Bazaar-specific helpers layered on top of the kit's canvas.js / qa.js.

import {expect} from '@playwright/test';
import {body, byAction, clickAction} from './canvas.js';

export const GAME_W = 1024;
export const GAME_H = 768;

const canvasBox = (page) => page.locator('canvas').first().boundingBox();

/**
 * Click a point given in GAME coordinates (1024x768), whatever size FIT scaled the canvas to.
 * Pass `box` when clicking repeatedly: measuring the canvas waits on rendered frames.
 */
export async function clickGamePoint(page, gx, gy, box) {
    box ??= await canvasBox(page);
    const s = box.width / GAME_W;
    await page.mouse.click(box.x + gx * s, box.y + gy * s);
}

/** Read a proxy's data-* geometry as numbers. */
export async function proxyGeometry(locator) {
    return locator.evaluate((n) => {
        const d = n.dataset, f = (k) => Number(d[k]);
        return {
            action: d.action,
            hit: {x: f('hitX'), y: f('hitY'), w: f('hitW'), h: f('hitH')},
            vis: {x: f('visX'), y: f('visY'), w: f('visW'), h: f('visH')},
        };
    });
}

/**
 * Click a grid of points that lie inside BOTH `action`'s clickable rect and `within`'s rect
 * (typically a modal's panel, so a click can't legitimately close it via the backdrop).
 *
 * Why a grid: a modal's content sits on top of the buttons it covers, and the centre of a covered
 * button often lands on some tile that swallows the click for an unrelated reason. Only the points
 * that fall on blank panel prove that "covered" really means "blocked".
 * Returns how many points were clicked, so a test can assert it actually tested something.
 */
export async function clickThrough(page, action, within, {cols = 4, rows = 3} = {}) {
    const [a, w] = await Promise.all([
        proxyGeometry(page.locator(`[data-action="${action}"]`)),
        proxyGeometry(page.locator(`[data-action="${within}"]`)),
    ]);
    const x0 = Math.max(a.hit.x, w.hit.x), x1 = Math.min(a.hit.x + a.hit.w, w.hit.x + w.hit.w);
    const y0 = Math.max(a.hit.y, w.hit.y), y1 = Math.min(a.hit.y + a.hit.h, w.hit.y + w.hit.h);
    if (x1 - x0 < 4 || y1 - y0 < 4) return 0;

    // The canvas does not move while a modal is open, so measure it once.
    const box = await canvasBox(page);
    let n = 0;
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            await clickGamePoint(page, x0 + ((c + 0.5) / cols) * (x1 - x0), y0 + ((r + 0.5) / rows) * (y1 - y0), box);
            n++;
        }
    }
    return n;
}

/**
 * Wait for the browser to produce `n` animation frames. A fixed waitForTimeout() is the wrong
 * tool for "nothing should happen" assertions: UiButton delivers clicks through a tween, so on a
 * slow (software-rendered / loaded CI) browser 300 ms may be less than ONE frame and the check
 * would pass vacuously. Frames are what the game advances on.
 */
export async function settle(page, n = 8) {
    await page.evaluate((frames) => new Promise((resolve) => {
        let left = frames;
        const tick = () => (--left <= 0 ? resolve() : requestAnimationFrame(tick));
        requestAnimationFrame(tick);
    }), n);
}

/** Wait until a modal is mounted AND fully faded in (so we are testing the settled state). */
export async function waitModalOpen(page, id) {
    await expect(body(page)).toHaveAttribute('data-modal', id);
    // Generous: the fade-in runs on game time, which crawls on a software-rendered browser.
    await expect(byAction(page, `${id}-backdrop`)).toHaveAttribute('data-alpha', '1', {timeout: 30_000});
}

export {clickAction};
