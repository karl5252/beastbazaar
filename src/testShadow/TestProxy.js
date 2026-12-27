// testShadow/TestProxy.js
//
// Exposes canvas UI as measurable DOM elements so Playwright can find them
// and click through with page.mouse.click().
//
// The proxies deliberately do NOT handle clicks. pointer-events is off, so
// the click falls through to the canvas and Phaser's own pointerdown handler
// runs — meaning tests exercise the real input path, not a test-only shim.
//
// Differences from the Phaser Basic Kit version (Phaser 3 / Beast Bazaar):
//
//  1. The proxy rectangle is the object's REAL CLICKABLE AREA (its
//     input.hitArea, transformed to world space), not its visual bounds.
//     If the two disagree, the proxy shows where clicks actually land, and
//     the geometry audit (tests/e2e/hit-areas.spec.js) fails. This is what
//     catches "the button looks big but only part of it is clickable".
//     The visual rectangle is exposed alongside as data-vis-*.
//
//  2. Proxies re-sync every frame (postupdate). Beast Bazaar creates
//     buttons first and parents them into modal containers afterwards, so a
//     one-shot getBounds() at creation time would be wrong. Test mode only.
//
//  3. A proxy is hidden when its object (or any parent) is invisible or
//     destroyed, so a closed modal leaves no stale proxies behind.
//
// Everything here no-ops when TEST_MODE is false.

import {TEST_MODE} from '../testMode.js';

const NOOP = Object.freeze({
    node: null, set() {
        return NOOP;
    }, label() {
        return NOOP;
    }, destroy() {
    }
});

const r = (n) => Math.round(n * 10) / 10;

/** World-space rectangle of an object's real hit area, or null if it has none. */
function hitRect(go) {
    const ha = go.input && go.input.hitArea;
    if (!ha || ha.width === undefined || ha.height === undefined || ha.radius !== undefined) return null;

    // Phaser measures hit areas from the object's TOP-LEFT (origin-adjusted),
    // so shift by the display origin before applying the world transform.
    const m = go.getWorldTransformMatrix();
    const ox = go.displayOriginX ?? 0;
    const oy = go.displayOriginY ?? 0;
    const pts = [
        [ha.x, ha.y], [ha.x + ha.width, ha.y],
        [ha.x + ha.width, ha.y + ha.height], [ha.x, ha.y + ha.height],
    ].map(([x, y]) => m.transformPoint(x - ox, y - oy));

    const xs = pts.map(p => p.x);
    const ys = pts.map(p => p.y);
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    return {x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y};
}

function boundsRect(go) {
    const b = go.getBounds();
    return {x: b.x, y: b.y, width: b.width, height: b.height};
}

function shown(go) {
    for (let o = go; o; o = o.parentContainer) {
        if (!o.active || !o.visible) return false;
    }
    return true;
}

function worldAlpha(go) {
    let a = 1;
    for (let o = go; o; o = o.parentContainer) a *= o.alpha;
    return a;
}

/**
 * Create a DOM stand-in that tracks a Game Object's clickable rectangle.
 *
 * @param scene       Phaser scene
 * @param gameObject  the thing being mirrored (must be interactive to get a
 *                    real hit rect; otherwise its visual bounds are used)
 * @param action      stable id for tests, e.g. 'roll', 'trade-close'. Use this
 *                    in selectors, NOT the label — labels change with language.
 * @param opts.label  aria-label (human-readable, may be localised)
 * @param opts.type   data-type, defaults to 'button'
 * @param opts.visual a different object whose bounds are the VISUAL area
 *                    (e.g. a button's bg sprite); defaults to gameObject
 * @param opts.state  initial data-* props
 */
export function addProxy(scene, gameObject, action, opts = {}) {
    if (!TEST_MODE) return NOOP;

    const dom = scene.add.dom(0, 0, 'div');
    dom.setOrigin(0, 0);
    dom.pointerEvents = 'none'; // DOMElement rewrites node.style every frame...
    const node = dom.node;
    node.style.pointerEvents = 'none'; // ...belt and braces for Phaser versions that don't.
    node.dataset.type = opts.type ?? 'button';
    node.dataset.action = action;
    node.setAttribute('role', 'button');
    if (opts.label) node.setAttribute('aria-label', opts.label);

    const visual = opts.visual ?? gameObject;
    let dead = false;
    let last = '';

    const set = (props = {}) => {
        for (const [k, v] of Object.entries(props)) {
            const s = String(v);
            if (node.dataset[k] !== s) node.dataset[k] = s;
        }
        return api;
    };

    const sync = () => {
        if (dead) return;
        if (!gameObject.active) return api.destroy();

        const visible = shown(gameObject);
        dom.setVisible(visible);
        if (!visible) return;

        const hit = hitRect(gameObject) ?? boundsRect(gameObject);
        const vis = boundsRect(visual);
        const key = [hit.x, hit.y, hit.width, hit.height, vis.x, vis.y, vis.width, vis.height].map(r).join(',');
        if (key === last) {
            set({alpha: r(worldAlpha(gameObject))});
            return;
        }
        last = key;

        dom.setPosition(hit.x, hit.y);
        node.style.width = `${hit.width}px`;
        node.style.height = `${hit.height}px`;
        dom.updateSize(); // re-measure after styling, or Phaser centres against a stale box.

        set({
            hitX: r(hit.x), hitY: r(hit.y), hitW: r(hit.width), hitH: r(hit.height),
            visX: r(vis.x), visY: r(vis.y), visW: r(vis.width), visH: r(vis.height),
            alpha: r(worldAlpha(gameObject)),
        });
    };

    const api = {
        dom,
        node,
        set,
        label(text) {
            node.setAttribute('aria-label', text);
            return api;
        },
        destroy() {
            if (dead) return;
            dead = true;
            scene.events.off('postupdate', sync);
            gameObject.off('destroy', api.destroy);
            // During scene shutdown the DisplayList is walking itself backwards and destroying
            // every child; destroying our DOM element from inside that loop splices the list
            // under it ("Cannot read properties of undefined (reading 'destroy')"). The list
            // destroys the element anyway, so only do it ourselves while the scene is alive.
            if (scene.sys.settings.status < Phaser.Scenes.SHUTDOWN) dom.destroy();
        },
    };

    scene.events.on('postupdate', sync);
    gameObject.once('destroy', api.destroy);
    scene.events.once('shutdown', api.destroy);

    if (opts.state) set(opts.state);
    sync();
    return api;
}

/**
 * Reflect scene-level state onto <body> so tests can assert without
 * reaching into any particular element.
 *   markScene(this, {difficulty: 'normal', lang: 'en'})
 */
export function markScene(scene, state = {}) {
    if (!TEST_MODE) return;

    const key = scene.scene.key;
    const stateKeys = Object.keys(state);

    document.body.dataset.scene = key;
    setBodyState(state);

    scene.events.once('shutdown', () => {
        if (document.body.dataset.scene === key) {
            delete document.body.dataset.scene;
        }

        for (const stateKey of stateKeys) {
            delete document.body.dataset[stateKey];
        }
    });
}

/** Update <body data-*> without touching data-scene. */
export function setBodyState(state = {}) {
    if (!TEST_MODE) return;
    for (const [k, v] of Object.entries(state)) {
        document.body.dataset[k] = String(v);
    }
}

/**
 * For modals launched OVER a scene. Uses data-modal so it doesn't stomp
 * data-scene. Returns an unmark fn — call it when the modal is destroyed.
 * (The kit version only cleaned up on scene shutdown; Beast Bazaar modals
 * are game objects that come and go within one scene.)
 */
export function markModal(scene, name) {
    if (!TEST_MODE) return () => {
    };
    document.body.dataset.modal = name;
    const unmark = () => {
        if (document.body.dataset.modal === name) {
            delete document.body.dataset.modal;
        }
    };
    scene.events.once('shutdown', unmark);
    return unmark;
}

/** For non-scene overlays (credits). Returns a close fn. */
export function markOverlay(name) {
    if (!TEST_MODE) return () => {
    };
    document.body.dataset.overlay = name;
    return () => {
        if (document.body.dataset.overlay === name) {
            delete document.body.dataset.overlay;
        }
    };
}
