// tests/e2e/game-modals.spec.js
//
// Run against the real MenuScene/GameScene (wired as in PATCH.md) and passing; each of these
// fails when the fix it guards is removed (checked by mutation).
//
// Invariant under test: while ANY modal is up, no game action outside it runs.
// "Ran" is judged by game state from window.__qa, not by what the overlay looks like.
//
// Two traps these tests are built to avoid (both made an earlier draft pass vacuously):
//  - clicking the CENTRE of a covered button: the modal's tiles sit there and swallow the click for
//    an unrelated reason. clickThrough() clicks a grid inside the panel instead.
//  - asserting right after a click: UiButton delivers clicks through a tween, so a leaked click
//    lands a few frames later. settle() waits for frames, not for wall-clock time.

import {expect, test} from '@playwright/test';
import {body, boot, clickAction} from '../helpers/canvas.js';
import {sample} from '../helpers/qa.js';
import {clickGamePoint, clickThrough, settle, waitModalOpen} from '../helpers/game.js';

async function startGame(page) {
    await boot(page, {scene: 'MenuScene'});
    await clickAction(page, 'start');
    await expect(body(page)).toHaveAttribute('data-scene', 'GameScene', {timeout: 10_000});
    await page.waitForFunction(() => typeof window.__qa?.getState === 'function');
}

const gameState = async (page) => {
    const {turn, hasRolled, hasExchanged, herd, bank, modal} = await sample(page);
    return {turn, hasRolled, hasExchanged, herd, bank, modal};
};

const ACTIONS = ['roll', 'bank', 'trade', 'end-turn'];

/** Click through every game button that sits under the open modal's panel; nothing may happen. */
async function expectGameFrozenBehind(page, modal) {
    const before = await gameState(page);

    let clicks = 0;
    for (const action of ACTIONS) {
        clicks += await clickThrough(page, action, `${modal}-panel`);
    }
    await settle(page, 10);

    // At least some of the buttons must actually be covered, or this test proves nothing.
    expect(clicks, 'no game button lies under the modal panel — nothing was tested').toBeGreaterThan(0);
    // Same game state AND the same modal still on top (it was not closed or replaced).
    expect(await gameState(page)).toEqual({...before, modal});
}

for (const modal of ['trade', 'bank']) {
    test(`${modal} modal: the buttons under it do nothing (fresh turn)`, async ({page}) => {
        // Fresh turn: Roll, Bank and Trade are live; End Turn is disabled (covered by the next test).
        await startGame(page);
        await clickAction(page, modal);
        await waitModalOpen(page, modal);
        await expectGameFrozenBehind(page, modal);
    });
}

test('trade and bank modals: End Turn under them does nothing (after rolling)', async ({page}) => {
    // End Turn is only enabled once the dice were rolled — otherwise a leaked click would be
    // refused for the wrong reason and the check would pass vacuously.
    test.slow();
    await startGame(page);
    await clickAction(page, 'roll');
    await expect(body(page)).toHaveAttribute('data-modal', 'dice');
    await expect(body(page)).not.toHaveAttribute('data-modal', /.+/, {timeout: 45_000});
    expect((await sample(page)).hasRolled).toBe(true);

    for (const modal of ['trade', 'bank']) {
        await clickAction(page, modal);
        await waitModalOpen(page, modal);
        await expectGameFrozenBehind(page, modal);
        await clickAction(page, `${modal}-close`);
        await expect(body(page)).not.toHaveAttribute('data-modal', /.+/, {timeout: 30_000});
    }
});

test('after the modal closes, the game accepts input again', async ({page}) => {
    await startGame(page);
    await clickAction(page, 'trade');
    await waitModalOpen(page, 'trade');
    await clickAction(page, 'trade-close');
    await expect(body(page)).not.toHaveAttribute('data-modal', /.+/);

    await clickAction(page, 'roll');
    await expect.poll(async () => (await sample(page)).hasRolled, {timeout: 10_000}).toBe(true);
});

test('the dice animation cannot be skipped by clicking End Turn', async ({page}) => {
    test.slow(); // the roll is ~3 s of GAME time; on a software-rendered CI browser that is far more wall time
    await startGame(page);
    await clickAction(page, 'roll');
    await expect(body(page)).toHaveAttribute('data-modal', 'dice');

    const turn = (await sample(page)).turn;
    for (let i = 0; i < 4; i++) {
        await clickAction(page, 'end-turn');
        await clickGamePoint(page, 512, 420);
    }
    await settle(page, 10); // clicks are delivered via a tween; give any leaked one time to land
    expect((await sample(page)).turn).toBe(turn);

    await expect(body(page)).not.toHaveAttribute('data-modal', /.+/, {timeout: 45_000});
    await clickAction(page, 'end-turn');
    await expect.poll(async () => (await sample(page)).turn, {timeout: 15_000}).toBe(turn + 1);
});

test('double-clicking a modal\'s close button does not freeze the game', async ({page}) => {
    // Regression for Modal.close() scheduling two fade-outs: the second threw inside Phaser's tween
    // update, after which no tween completed — and every UiButton click is delivered via a tween.
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await startGame(page);

    await clickAction(page, 'trade');
    await waitModalOpen(page, 'trade');
    const box = await page.locator('[data-action="trade-close"]').boundingBox();
    await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
    await expect(body(page)).not.toHaveAttribute('data-modal', /.+/);
    await page.waitForTimeout(600);

    expect(errors).toEqual([]);
    await clickAction(page, 'roll');
    await expect.poll(async () => (await sample(page)).hasRolled, {timeout: 10_000}).toBe(true);
});
