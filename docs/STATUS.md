# Project status: SHELVED – INDEFINITELY

Recorded 28 December 2026.

This is a **deliberate prioritisation decision by the project owner, not a technical failure**. Beast Bazaar began as a
personal proof of concept and learning exercise, and it has served that purpose. Further development is not a priority.

## Tasks

| Task | State |
|---|---|
| TASK001: baseline and recovery preparation | completed (`TASK001-assessment.md`) |
| TASK002 | completed; it has no separate document in this repository |
| TASK003: test infrastructure recovery | completed, merged by pull request #8 (`task003.md`) |
| TASK004: canonical rules review | **suspended**; research and findings preserved |
| All later tasks | **deferred indefinitely** |

## Where things are

| Item | Location |
|---|---|
| Last verified code | `master` at `6b814e0`. `npm run verify` passed on it |
| Tag | `baseline-1.5.9` (`7cd2f25`) |
| TASK004 work, including this file | branch `design/TASK004-canonical-rules`, not merged, no pull request |
| Release archive | `dist/1.5.9.zip` and a copy in `../superfarmer-releases/1.5.9.zip` |
| Archive SHA-256 | `c43d6cea43c5f4c53f8ba783523f530f610155b6e58caf1fcaa3fb770e583798` |

`master` does not carry this status; it is recorded only on the TASK004 branch.

**Not in Git, on one machine only:** the release archive (both copies are on the same disk), local quality reports in
`.quality/reports/`, and `.env.local`. Copy the archive to another disk or service if it matters.

## Preserved documents and results

| File | Content | Standing |
|---|---|---|
| `task004.md` | rules as implemented, defects, decisions | reviewed in discussion; not an approved specification |
| `task004-simulation.md` | method, assumptions, limitations, summary | exploratory |
| `task004-simulation-results.md` | 24 configurations, 20,000 games each | complete; two identical runs |
| `task004-dice-results-PARTIAL.md`, `.json` | 216 configurations, 200 games each | **partial and unverified** |
| `../scripts/simulation/simulate.mjs` | produces the complete results | exploratory |
| `../scripts/simulation/dice-comparison.mjs` | dice, dog and exchange comparison | exploratory, **unverified** |
| `../RULES.md` | earlier draft of implemented behaviour | **not canonical**; errors listed in `task004.md` |

The canonical `RULES.md` that TASK004 was to deliver was **not written**.

## Design decisions

### Approved
| ID | Decision |
|---|---|
| D6 | Keep the current breeding formula as the initial canonical balance baseline |
| D7 | Keep single-die breeding for animals already owned |
| D23 | Evaluate victory immediately after each completed atomic action, for all affected players. The first satisfied condition ends the game; simultaneous winners by the same action are joint winners. **Not implemented** |

### Provisional
| ID | Decision |
|---|---|
| D8 | Target length: 2 players 25–40 rounds (about 15–25 min); 3 players 20–35 (20–30 min); 4 players 20–30 (25–40 min). Balance targets, not strict limits |

### Unresolved
| ID | Question |
|---|---|
| D1 | Starting herd |
| D2 | Should bank stock scale with player count? |
| D3 | First player |
| D4 | Dice tables and levels (under investigation; see below) |
| D5 | What should difficulty mean? |
| D9 | Can Cow and Horse be bred from nothing? |
| D10 | Do used guard dogs return to the bank? |
| D11 | Does a predator cancel all breeding? |
| D12 | Does a predator take all exposed animals? |
| D13 | What is the player told after a roll? |
| D14 | Bank exchanges per turn |
| D15 | Exchange before rolling |
| D16 | Exchange rates |
| D17 | Offers the target cannot yet pay |
| D18 | Expiry counted in turns or rounds |
| D19 | Offer limits and reservation of animals |
| D20 | Can the sender cancel an offer? |
| D21 | Are herds open or private? Needed before any AI work |
| D22 | Actions allowed before the roll, and whether the core enforces order |
| D24 | What can be traded between players, at what ratios |

Options and current behaviour for each are in `task004.md`.

**D4 investigation, as last requested.** The owner judged Medium excessively punitive rather than strategically
challenging. The planned comparison was: Easy; Normal A (one green Rabbit face becomes Fox); Normal B (one red Rabbit
face becomes Wolf); Hard (current Medium). Each with used dogs removed or returned, and with the current exchange rule or
one transaction using an integer multiple of a single rate. None of these variants is approved.

## Outstanding defects (none fixed)

| Defect | Reference |
|---|---|
| A win has no effect; the game cannot end | `task004.md` section 9 |
| Medium difficulty cannot be selected | section 2 |
| No message says what a roll did, including losses (design: D13) | section 4 |
| Offers can be deleted before the target sees them; with 4 players and 3-turn expiry one opponent never sees them (design: D17, D18) | section 6 |
| Core accepts trades from a non-target, non-whole amounts and unknown names; a nonexistent target crashes. The screen prevents these | section 6 |
| Literal `{player}` and overlapping controls in the trade window | section 6 |
| How to Play says only doubles breed, and omits that a used dog is lost | sections 3, 4 |
| Bank window shows fox and wolf icons for the dog rates | section 5 |
| Missing `logger` imports in `GameController.js` and `DiceRoller.js` | `TASK001-assessment.md` |
| Returning to the menu doubles event listeners | `TASK001-assessment.md` |
| Missing `assets/splash_screen_pixel.png`; no favicon | `TESTING.md` |
| Weak arguments in `exchange.logic.test.js` | `task004.md` section 6 |

Technical debt: 10 baselined lint findings; `Phaser` used as a global (works on 3.55 only); test readiness read from
`data-alpha` (`TESTING.md`); Phaser migration and AI opponents not started.

## How to resume

1. Read this file, then `task004.md`, then `task004-simulation.md`.
2. `git fetch origin`, then `git switch design/TASK004-canonical-rules`.
3. Use Node `^20.19.0 || >=22.12.0`. Run `npm ci`, then `npx playwright install chromium`.
4. Run `npm run verify` before changing anything, to learn what has aged. Details in `TESTING.md`.
5. Decide whether to finish TASK004. If so, start with D4.
6. To run the comparison in full (not verified; the stopped run did 144 of 216 configurations in under 15 minutes on 12 cores):
   `node scripts/simulation/dice-comparison.mjs --out docs/task004-dice-results.md`
   First check that its Easy rows with exchange `single` and used dogs `removed` or `n/a` match
   `task004-simulation-results.md`; they should match exactly.
7. Approve the decisions, write the canonical `RULES.md`, and only then plan implementation.

Before any build: `npm run build` increases the build number and empties `dist/`, including the archive there.

The `origin` remote still uses the repository's old name (`superfarmer`, now `beastbazaar`); GitHub redirects it.
