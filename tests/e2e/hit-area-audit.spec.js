// tests/e2e/hit-area-audit.spec.js
//
// Run against the real scenes (see PATCH.md): passes, and fails if UiButton's hit rect is moved off the visual.
//
// Every proxy of type "button" mirrors the object's real input.hitArea and
// carries its visual bounds next to it. They must agree. New buttons get
// audited for free as soon as they are given an `action:`.

import {expect, test} from '@playwright/test';
import {body, boot, clickAction} from '../helpers/canvas.js';
import {proxyGeometry} from '../helpers/game.js';

const TOL = 1.5; // px, game space

async function auditVisibleButtons(page, scene) {
    const buttons = page.locator('[data-type="button"]');
    const count = await buttons.count();
    expect(count, `no button proxies found on ${scene} — are actions wired?`).toBeGreaterThan(0);

    const problems = [];
    for (let i = 0; i < count; i++) {
        const node = buttons.nth(i);
        if (!(await node.isVisible().catch(() => false))) continue; // hidden = not on screen right now
        const g = await proxyGeometry(node);
        const d = {
            x: Math.abs(g.hit.x - g.vis.x), y: Math.abs(g.hit.y - g.vis.y),
            w: Math.abs(g.hit.w - g.vis.w), h: Math.abs(g.hit.h - g.vis.h),
        };
        if (Math.max(d.x, d.y, d.w, d.h) > TOL) {
            problems.push(`${scene}/${g.action}: clickable ${JSON.stringify(g.hit)} vs visual ${JSON.stringify(g.vis)}`);
        }
    }
    expect(problems, problems.join('\n')).toEqual([]);
}

test('MenuScene: every button is clickable exactly where it is drawn', async ({page}) => {
    await boot(page, {scene: 'MenuScene'});
    await auditVisibleButtons(page, 'MenuScene');
});

test('GameScene: every button is clickable exactly where it is drawn', async ({page}) => {
    await boot(page, {scene: 'MenuScene'});
    await clickAction(page, 'start');
    await expect(body(page)).toHaveAttribute('data-scene', 'GameScene', {timeout: 10_000});
    await auditVisibleButtons(page, 'GameScene');
});

test('GameScene: modal buttons are clickable exactly where they are drawn', async ({page}) => {
    test.slow(); // each modal fades in over game time; slow (software-rendered) browsers need wall time
    await boot(page, {scene: 'MenuScene'});
    await clickAction(page, 'start');
    await expect(body(page)).toHaveAttribute('data-scene', 'GameScene', {timeout: 10_000});

    for (const modal of ['trade', 'bank']) {
        await clickAction(page, modal);
        await expect(body(page)).toHaveAttribute('data-modal', modal);
        await expect(page.locator(`[data-action="${modal}-backdrop"]`)).toHaveAttribute('data-alpha', '1', {timeout: 30_000});
        await auditVisibleButtons(page, `${modal}-modal`);
        await clickAction(page, `${modal}-close`);
        await expect(body(page)).not.toHaveAttribute('data-modal', /.+/);
    }
});
