# Local quality gate

All verification runs on your own machine. There is no hosted CI and there are no Git hooks.
Every command exits 0 on success and non-zero on failure, so a hosted runner could call the same commands later.

## First-time setup

Needs Git and Node `^20.19.0 || >=22.12.0` (`.nvmrc` pins 20.19.0).

```bash
npm ci
npx playwright install chromium
```

## Commands

| Command | What it runs | Typical time | Use it |
|---|---|---|---|
| `npm run check` | metadata, lint, unit tests | 3 s | before every commit |
| `npm run verify:build` | `check` + build + smoke test of the built bundle | 30 s | when the build, assets, dependencies or Phaser usage change |
| `npm run verify` | `verify:build` + all browser tests on the dev server | 2 min | before merging into `master` |
| `npm run verify:build -- --dist dist` | as `verify:build`, but tests an existing bundle without rebuilding | 30 s | on the bundle you are about to release |

While developing: `npm test` (unit tests, watch mode), `npm run lint`, `npm run test:e2e`.
To run the built-bundle test alone after a build: `npx playwright test -c playwright.production.config.js`.

The gate uses ports 8100 and 4173 and always starts its own servers. It fails if a port is taken.

## Machines without a GPU

```bash
# bash
QUALITY_NO_GPU=1 npm run verify
# PowerShell
$env:QUALITY_NO_GPU = '1'; npm run verify; Remove-Item Env:QUALITY_NO_GPU
```

Software WebGL renders this game at about 23 fps, and 10 fps with a window open, which is what caused the earlier
timeouts. In this mode the interaction tests switch WebGL off, so Phaser uses its Canvas renderer. The production smoke
test still uses WebGL. A no-GPU run is **not** release evidence, because players get the WebGL renderer.

Set this if `verify` times out on a machine where Chromium cannot use the GPU (virtual machine, remote desktop, runner).

### The Canvas fallback is not equivalent to WebGL coverage

A passing no-GPU run says that game logic and input work under Phaser's Canvas renderer. It says nothing about how the
WebGL renderer behaves: shaders, textures, blending, tints, masks, text and image appearance, performance, and context
loss are all untested by the interaction tests in this mode.

The smoke test does not switch WebGL off, but in this mode it runs on software WebGL, and it covers only a short path.
The game uses `Phaser.AUTO` and the test does not assert which renderer started, so where WebGL is unavailable it
falls back to Canvas and still passes. Use a GPU run for anything that depends on rendering.

## Buttons that apply a click late

A `UiButton` runs its `onClick` after an 80 ms tween. Animal tiles and the close button act at once. A test can
therefore click a button that the previous click has not enabled yet, and the press is silently ignored. Wait for a
visible result of each `UiButton` click before the next step. Before clicking a button that an earlier click enables,
wait for it to be ready, then click once:

```js
await expect(byAction(page, 'trade-create')).toHaveAttribute('data-alpha', '1');
await clickAction(page, 'trade-create');
```

### Known limitation: readiness is read from the button's appearance

The test proxy has no "enabled" property. `data-alpha` is the drawn opacity of the button and its parents:
`UiButton.setEnabled(false)` fades the button to 0.55, which the proxy reports as `0.6`. The assertion therefore
depends on how a disabled button is drawn. If that changes (a tint, a different sprite, or an opacity that rounds to 1),
the assertion passes for a disabled button, the click is ignored, and the test fails later with a less clear message.
A value of `1` also requires the surrounding window to have finished fading in.

During the Phaser migration, consider having the test proxy publish an explicit enabled state. Not done now, because it
changes game source.

## Canvas geometry in tests

Tests aim at the game in its own 1024x768 coordinates. `clickGamePoint` converts them using the canvas position and
size on the page. Without a `box` argument it measures on every call. `clickThrough` measures once per grid and reuses
the result, because measuring waits on rendered frames.

The reuse is safe today: the viewport is fixed at 1024x768, the game uses `Scale.FIT` with `CENTER_BOTH`, and no test
resizes the page between the measurement and the last click. Checked on 28 December 2026 by measuring again after each
grid: identical in all 16 grids, both with the GPU and with `QUALITY_NO_GPU=1`.

A `box` is valid only until the layout changes. Measure again after any of these:

- `page.setViewportSize`, or a different viewport or device profile (each new page or test measures for itself);
- rotating between portrait and landscape;
- entering or leaving fullscreen;
- anything that shows, hides or resizes page content around the canvas, including mobile browser bars and the on-screen
  keyboard;
- scrolling or zooming the page;
- navigation or reload;
- a change in the game to its size, scale mode or centring.

For responsive and mobile tests: after a resize or rotation, wait until Phaser has applied the new scale (the canvas
size stops changing over several frames) before measuring, and do not keep a `box` across the change. `FIT` leaves
empty bands when the aspect ratio differs, so always use the measured `x` and `y`, never the viewport's corner. The
pixel positions in the production smoke test (`pixel()`) are screen coordinates that assume a 1024x768 viewport; they
must be converted the same way before that test runs at another size. The `data-hit-*` values that `clickThrough` reads
are game coordinates, but they must be read again if the game lays out its contents differently.

## Reports

Each run writes `.quality/reports/<time>_<commit>[-dirty]_<mode>/` (ignored by Git):

| File | Contents |
|---|---|
| `summary.md`, `summary.json` | result, full commit, uncommitted files, Node version, bundle SHA-256, stage results |
| `<stage>.log` | full output of each stage |
| `unit.xml` | unit results (JUnit) |
| `e2e-html/`, `production-html/` | browsable Playwright reports; `*-artifacts/` hold traces of failures |

A run fails if the commit or the uncommitted changes differ at the end from the start. `-dirty` reports describe
uncommitted work and cannot be tied to a commit alone. Reports are not shared automatically: paste `summary.md` into the
pull request. Delete old reports when you like.

## Acceptance criteria

| Change | Required |
|---|---|
| Commit | `npm run check` passes |
| Merge into `master` | `npm run verify` passes with `Usable as release evidence: true` (clean tree, GPU) |
| Release | the merge criterion, then `verify:build -- --dist dist` passes on the exact bundle to be uploaded, and the report's SHA-256 is kept with the release |

Also required:

- Retries are off. An intermittent failure is a failure: find the cause rather than raising a timeout or retrying.
- A fixed defect comes with a test that fails without the fix.
- The lint baseline (`scripts/lint-baseline.json`) may shrink. Adding to it needs a stated reason.

**Release warning:** `npm run build` increases the build number and empties `dist/`, including any zip stored there.
Move release zips elsewhere first, commit the version files, then verify. The gate itself builds into `.quality/dist`
and never touches `dist/`.

## Risk-based coverage

Priority follows how likely a failure is and how badly it affects a game in progress.

| Risk | Impact | Covered by | Level |
|---|---|---|---|
| Animals gained, lost or exchanged wrongly | corrupts the game | unit tests; `game-flows.spec.js` (bank, trade, predator) | unit, browser |
| Input reaches the game behind a window or dice roll | unintended moves | `game-modals.spec.js` | browser |
| Buttons not clickable where drawn | game unusable | `hit-area-audit.spec.js` | browser |
| Built game fails although the dev server works | release broken | `tests/production/smoke.spec.js` | built bundle |
| Assets missing from the build | release broken | smoke test asset check | built bundle |
| Test hooks active for players | cheating, clutter | smoke test `?testMode` check | built bundle |
| Version or dependency drift | unreproducible build | `scripts/check-metadata.mjs` | static |
| New programming errors | crashes | lint against the baseline | static |

Run the whole suite before a merge: it is short enough that selecting a subset is not worth the risk. While working, run
the rows your change touches.

### Not covered

- Victory and end of game (the game has none yet).
- Returning to the menu and starting a second game (known listener defect).
- Rejecting and expiring trade offers in the UI (unit tests cover part of the logic).
- Medium difficulty (cannot be selected).
- Visual appearance, languages other than the browser default, mobile and touch, the itch.io frame, Firefox and Safari.
- Window sizes other than 1024x768, resizing and rotation.
- WebGL rendering behaviour in no-GPU runs (see above).
- Breeding balance. The formula is still an open design decision (`RULES.md` section 4); current tests only pin the
  present behaviour.

## Known exceptions

These are tolerated by name. Remove each exception when its defect is fixed.

| Exception | Where |
|---|---|
| `assets/splash_screen_pixel.png` is requested but does not exist | smoke test `KNOWN_MISSING` |
| No `favicon.ico` | smoke test `KNOWN_MISSING` |
| 10 lint findings, including two missing `logger` imports and unused variables | `scripts/lint-baseline.json` |
| `Phaser` is used as a global (works on 3.55 only) | `.eslintrc.cjs` |
