// ui/inputLock.js
//
// Scene-level input lock for modals. Phaser's topOnly hit-testing is a
// visual guarantee ("the overlay is on top"), not a logical one: anything
// that slips past it (a non-interactive overlay, a fade-in frame, a click
// queued by a button tween, a HUD icon wired straight to pointerdown) can
// still fire a game action while a modal is up.
//
// This is the logical guarantee. Every modal pushes itself on the scene's
// lock stack while it exists; actions check isBlocked() before they run.
// Only objects INSIDE the top-most lock (the modal's own buttons) pass.

const KEY = '__inputLocks';

/** Live (not yet destroyed) locks, oldest first. Self-heals after scene restarts. */
function live(scene) {
    const locks = (scene[KEY] ??= []);
    scene[KEY] = locks.filter(o => o.active);
    return scene[KEY];
}

export function pushLock(scene, owner) {
    live(scene).push(owner);
}

export function popLock(scene, owner) {
    const locks = scene[KEY];
    if (!locks) return;
    const i = locks.indexOf(owner);
    if (i >= 0) locks.splice(i, 1);
}

export function topLock(scene) {
    const locks = live(scene);
    return locks[locks.length - 1] ?? null;
}

export function isLocked(scene) {
    return topLock(scene) !== null;
}

/**
 * True when `gameObject` must NOT react right now: a modal is up and the
 * object is not part of it. Pass nothing to ask about scene-level actions.
 */
export function isBlocked(scene, gameObject = null) {
    const top = topLock(scene);
    if (!top) return false;
    for (let o = gameObject; o; o = o.parentContainer) {
        if (o === top) return false;
    }
    return true;
}

export function resetLocks(scene) {
    scene[KEY] = [];
}
