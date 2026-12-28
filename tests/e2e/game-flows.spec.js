// Highest-risk player journeys, end to end: these move animals between herds.
// Dice are controlled from the test by overriding Math.random; no game code is involved.

import {expect, test} from '@playwright/test';
import {body, boot, byAction, clickAction, clickCanvasElement} from '../helpers/canvas.js';
import {sample} from '../helpers/qa.js';
import {waitModalOpen} from '../helpers/game.js';

// Both dice are 12-sided; these values pick the same face index on each (see DiceConfig.js, Easy).
const RABBITS = 0.5 / 12;
const SHEEP = 6.5 / 12;
const PIGS = 8.5 / 12;
const PREDATORS = 11.5 / 12; // green Fox, red Wolf

const noModal = (page) => expect(body(page)).not.toHaveAttribute('data-modal', /.+/, {timeout: 20_000});
const state = (page, pick) => expect.poll(async () => pick(await sample(page)), {timeout: 10_000});

/**
 * Press a UiButton that an earlier click enables. A UiButton applies its click only after an 80 ms
 * tween, so the next button may still be disabled; a disabled button ignores the press and does
 * not count it in data-presses. Press until one is counted. A button that has gone was pressed.
 */
async function pressWhenEnabled(page, action) {
    await expect(async () => {
        const buttons = byAction(page, action);
        if (await buttons.count()) await clickAction(page, action);
        expect(await buttons.evaluateAll((nodes) => nodes.every((n) => n.dataset.presses !== '0'))).toBe(true);
    }).toPass({timeout: 10_000});
}

async function startGame(page) {
    await page.addInitScript(() => {
        const real = Math.random.bind(Math);
        Math.random = () => window.__die ?? real();
    });
    await boot(page, {scene: 'MenuScene'});
    await clickAction(page, 'start');
    await expect(body(page)).toHaveAttribute('data-scene', 'GameScene');
    await page.waitForFunction(() => typeof window.__qa?.getState === 'function');
}

async function roll(page, die) {
    await page.evaluate((v) => { window.__die = v; }, die);
    await clickAction(page, 'roll');
    await state(page, (s) => s.hasRolled).toBe(true);
    await page.evaluate(() => { window.__die = null; });
    await noModal(page);
}

async function endTurn(page) {
    const {turn} = await sample(page);
    await clickAction(page, 'end-turn');
    await state(page, (s) => s.turn).toBe(turn + 1);
}

async function openModal(page, id) {
    await clickAction(page, id);
    await waitModalOpen(page, id);
}

test('bank exchange once per turn, then a guard dog is spent on a predator', async ({page}) => {
    await startGame(page);
    await roll(page, SHEEP);
    await state(page, (s) => s.herd.Sheep).toBe(1);

    await openModal(page, 'bank');
    await clickAction(page, 'bank-give-sheep');
    await clickAction(page, 'bank-receive-foxhound');
    await clickAction(page, 'bank-confirm');
    await noModal(page);
    await state(page, (s) => [s.herd.Sheep, s.herd.Foxhound, s.bank.Sheep, s.bank.Foxhound, s.hasExchanged])
        .toEqual([0, 1, 24, 3, true]);

    await endTurn(page);
    await roll(page, RABBITS);
    await endTurn(page);

    await roll(page, PREDATORS);
    await state(page, (s) => s.herd.Foxhound).toBe(0);
});

test('a trade offer is posted to another player and accepted on their turn', async ({page}) => {
    await startGame(page);
    await roll(page, SHEEP); // player 1: one sheep
    await endTurn(page);
    await roll(page, PIGS);  // player 2: one pig
    await endTurn(page);
    await roll(page, RABBITS);

    await openModal(page, 'trade');
    await clickAction(page, 'trade-target-1');
    await clickAction(page, 'trade-offer-sheep');
    await clickAction(page, 'trade-want-pig');
    await pressWhenEnabled(page, 'trade-create'); // enabled once the target's tween has run
    await noModal(page);
    await state(page, (s) => s.pendingTrades.length).toBe(1);
    await endTurn(page);

    await clickCanvasElement(page.locator('[data-action^="trade-accept-"]'), page);
    await state(page, (s) => [s.pendingTrades.length, s.herd.Sheep, s.herd.Pig]).toEqual([0, 1, 0]);
    await expect(byAction(page, 'roll')).toBeVisible();

    await roll(page, RABBITS);
    await endTurn(page); // back to player 1, who now holds the pig
    await state(page, (s) => [s.herd.Sheep, s.herd.Pig]).toEqual([0, 1]);
});
