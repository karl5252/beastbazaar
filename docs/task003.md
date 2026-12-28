# TASK003: test infrastructure recovery

Saved 27 December 2026, updated 28 December. **Status: completed and closed on 28 December 2026.**

Merged into `master` by pull request #8 (merge commit `6b814e0`). `npm run verify` passed on clean `master` and the report
counts as release evidence. A copy of the release archive `1.5.9.zip` is kept outside the repository in
`../superfarmer-releases/`; the original is still in `dist/`. Sections below record the state while the task was open.

## 1. Where things stand

- Branch: `recovery/TASK003-test-infrastructure`, created from `master` at `7cd2f25` (tag `baseline-1.5.9`).
- No game source (`src/`, `public/`) changed. No dependencies were upgraded.

## 2. Scope you set

No GitHub Actions, hosted runners, mandatory hooks or external CI services, but stay CI-compatible. Repair ESLint, find
the root cause of the Playwright timeouts (not only longer timeouts), synchronise package metadata and lockfile, give
separate commands for fast validation, build verification and full regression, test the real production bundle, tie local
reports to the commit, document acceptance criteria, and select coverage by risk.

## 3. Root causes found

| Problem | Cause |
|---|---|
| Browser test timeouts | Playwright's default headless shell renders WebGL in software (SwiftShader): about 23 fps, 10 fps with a window open. `clickThrough` also measured the canvas before every click (236 ms each, about 6 ms on GPU). |
| ESLint did not run | `.eslintrc.cjs` used `globals` without requiring it. |
| Version drift in the lockfile | `scripts/version-bump.mjs` updated `package.json` only. |

**Found after the first commit (28 December).** `npm run verify` on the clean commit `34c4cb9` failed in the new trade
flow test: `trade-create` was pressed 70 ms after the target player, before the target's 80 ms tween had enabled it. The
test failed 11 of 12 repeats. The earlier passing runs in section 5 did not expose this race.

A first fix pressed the button until the press was counted. Review replaced it with a readiness assertion (`data-alpha`
is `1`) followed by one click, and the trade test now also fails on uncaught page errors.

**Known test infrastructure limitation:** `data-alpha` reflects how a disabled button is drawn, not an explicit enabled
state (`docs/TESTING.md`). Consider adding that state to the test proxy during the Phaser migration.

## 4. What changed

| Area | Files |
|---|---|
| Gate and reports | `scripts/quality.mjs`, `scripts/check-metadata.mjs` |
| Lint | `.eslintrc.cjs`, `.eslintignore`, `scripts/lint.mjs`, `scripts/lint-baseline.json` |
| Playwright | `playwright.config.js`, `playwright.production.config.js`, `tests/shared.config.js`, `tests/helpers/game.js` |
| Tests | `tests/e2e/game-flows.spec.js` (new), `tests/production/smoke.spec.js` (moved from `tests/e2e/` and rewritten) |
| Metadata | `package.json`, `package-lock.json`, `.nvmrc`, `scripts/version-bump.mjs`, `.gitignore` |
| Documentation | `docs/TESTING.md`, this file |

Commands: `npm run check` (3 s), `npm run verify:build` (30 s), `npm run verify` (2 min).

## 5. Verification

| Check | Result |
|---|---|
| `npm run verify` on a fresh copy after `npm ci`, three consecutive runs | all passed, identical bundle hash |
| `npm run verify` with `QUALITY_NO_GPU=1`, in the project folder | passed, 11/11 browser tests |
| `verify:build -- --dist dist` after `npm run build`, on the fresh copy | passed |
| Smoke test against broken bundles (image removed, Bank disabled, End Turn disabled) | failed as intended |
| Metadata drift and a new lint error | both rejected |

These runs happened before the commit. A `-dirty` report is not release evidence; the three fresh-copy runs counted as
clean only because the copy was committed to a temporary repository. The result for the committed tree is in the pull
request.

Before committing, a corrupted line in `.eslintignore` (`.eslintrc.cjs.quality`, two entries joined) was split, and the
canvas geometry and Canvas fallback notes were added to `docs/TESTING.md`.

## 6. Judgement calls you may want to change

1. **No-GPU mode uses Phaser's Canvas renderer** for interaction tests, so it does not exercise the renderer players
   get. The smoke test keeps WebGL, and no-GPU runs do not count as release evidence.
2. **Lint findings are baselined, not fixed**, to avoid editing game code. Ten remain, including two real defects
   (missing `logger` imports). `Phaser` is declared as a global, which holds only on 3.55.
3. **`@playwright/test` moved to `devDependencies`.**
4. **`version-bump.mjs` now also updates the lockfile** (a change to your release script).
5. **Named exceptions in the smoke test:** the missing `splash_screen_pixel.png` and `favicon.ico`.
6. **Existing `test.slow()` calls were left in place.** With the speed-up they may no longer be needed.

## 7. Warnings

- `npm run build` empties `dist/`, which would delete `dist/1.5.9.zip`. Move the zip first.
- `.quality/reports/` also holds failed reports from while the gate was being built. They are ignored by Git.

## 8. Not covered by tests

Victory and end of game, restarting from the menu, rejecting and expiring offers in the UI, Medium difficulty, visual
appearance, mobile and touch, the itch.io frame, Firefox and Safari, breeding balance.

## 9. Still open from earlier tasks

- Game defects listed in `docs/TASK001-assessment.md` section 3.
- Rule decisions in `RULES.md` section 11, including the breeding formula (section 4).
- Phaser migration and AI opponents, not started.
- `origin` still uses the old repository name (`superfarmer`, now `beastbazaar`).
