// tests/e2e/production-smoke.spec.js
//
// The game WITHOUT ?testMode, as a player gets it: the Test Shadow is a no-op there, and none of
// the game code may depend on it. (A UiButton once read proxy.node.dataset, which is null in this
// mode, so every click threw. All other specs run in test mode and could not see it.)
// There are no proxies to click, so this drives the canvas by game coordinates.

import {expect, test} from '@playwright/test';
import {clickGamePoint, settle} from '../helpers/game.js';

test('without ?testMode: start a game, roll, open and close a modal, no page errors', async ({page}) => {
    test.slow();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await page.goto('/');
    await expect(page.locator('canvas')).toBeVisible();
    await expect(page.locator('body')).not.toHaveAttribute('data-scene', /.+/); // really not in test mode
    await page.waitForTimeout(4000);

    await clickGamePoint(page, 512, 700);        // START GAME
    await settle(page, 20);
    await clickGamePoint(page, 152, 420);        // ROLL
    await settle(page, 20);
    await page.waitForTimeout(8000);             // let the dice modal finish
    await clickGamePoint(page, 632, 420);        // BANK
    await settle(page, 20);
    await clickGamePoint(page, 512 + 450 - 40, 384 - 325 + 40); // the modal's ✖
    await settle(page, 20);

    expect(errors).toEqual([]);
});
