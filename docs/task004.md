# TASK004: canonical rules review

28 December 2026. **Status: SUSPENDED. The project is shelved (`STATUS.md`). D6, D7 and D23 are approved, D8 is provisional; no gameplay code has changed.**

Reviewed: `master` at `6b814e0` (game code identical to `baseline-1.5.9`), `RULES.md`, `src/`, `tests/`, Git history.
The original Super Farmer rules were not used as a reference.

**How to read this.** "Verified" means a script ran the real `Logic` class. Other statements come from reading the code.
Line numbers refer to `master` at `6b814e0`. A *turn* is one player's turn; a *round* is one turn for every player.
Decisions are numbered D1 to D24 and collected at the end.

## Decisions so far

| ID | Decision |
|---|---|
| D6 | Keep the current breeding formula as the initial canonical balance baseline. |
| D7 | Keep single-die breeding for animals already owned. |
| D8 | Provisional targets, not strict limits: 2 players 25–40 rounds (about 15–25 min); 3 players 20–35 (20–30 min); 4 players 20–30 (25–40 min). |
| D23 | Evaluate victory immediately after each completed atomic gameplay action, for all players affected. The game ends when the first victory condition is satisfied. Players who satisfy it through the same action are joint winners. |

The sections below describe the game **as implemented**, which does not yet follow D23.

Consequences of D23 to carry into the specification:

- A player can win by exchanging before rolling, without rolling that turn.
- An accepted offer can end the game for the sender outside their turn, and can produce joint winners.
- No roll is needed to survive after completing the set, so the risk described in section 9 disappears.

Balance evidence: [task004-simulation.md](task004-simulation.md).

## Most important findings

1. **A win has no effect.** The game detects it and writes a log line. Play cannot finish.
2. **The breeding formula sets the length of the game.** In simulation the current formula finishes about 3.5 to 4.3 times
   sooner than the previous one in 2 and 4 player games on Easy.
3. **Offers can vanish unseen**, in two separate ways. With 4 players and 3-turn expiry, one opponent never sees them.
4. **Hidden herds are not really hidden.** Bank stock and offer behaviour reveal them.
5. **The player is never told what a roll did**, including losing animals or a guard dog.
6. **Medium difficulty cannot be selected**, so it has never been played through the menu.

## Corrections to the current `RULES.md`

| `RULES.md` says | Actually |
|---|---|
| Section 4: a first Horse or Cow "can only come from a trade" | A bank exchange also works. They cannot come from breeding. |
| Section 4: doubles (implicitly any animal) | Only Rabbit, Sheep and Pig can be doubles. |
| Section 10: `readme.md` is not on this branch | It is now. |

---

## 1. Initial game state and bank population

### Current behaviour

| Item | Value |
|---|---|
| Players | 2 to 4, hot-seat. Default names Farmer1 to Farmer4, at most 12 characters |
| Starting herd | nothing, for everyone |
| First player | seat 1, always |
| Turn counter | starts at 0 |
| Options | difficulty (Easy default), offer expiry 3 to 7 turns (default 5) |

| Animal | Bank stock and maximum | Part of winning set |
|---|---|---|
| Rabbit | 60 | yes |
| Sheep | 24 | yes |
| Pig | 20 | yes |
| Cow | 12 | yes |
| Horse | 4 | yes |
| Foxhound | 4 | no |
| Wolfhound | 2 | no |

The stock does not depend on the number of players. Animals are never created: they move between the bank and herds,
except a used-up guard dog, which is removed from the game.

### Sources
`Logic.js:21-29`, `constants/BankConfig.js`, `PlayerState.js:5-13`, `MenuScene.js:25-30`, `GameController.js:12-17`.
The bank numbers are written twice (`Logic.js` and `BankConfig.js`); `AnimalConfig.js` holds a partial third copy that
nothing uses for stock.

### Test coverage
Empty starting herd (`player.test.js`). Full bank contents (`logic.bank.test.js`). No test for player count limits or menu options.

### Inconsistencies and defects
- Duplicated stock numbers can drift apart.
- After "Return to Main Menu" and a new game, event listeners are doubled (`docs/TASK001-assessment.md`, defect 3).

### History
Stock is unchanged since the first logic commit (`84fe507`, 10 December 2025).

### Balance implications
- With an empty start, progress begins only with doubles (30.6% of Easy rolls show a predator-free double).
- **4 Horses, up to 4 players:** one player holding 2 or more Horses reduces what others can get.
- Rabbits are the scarce resource in long games: the bank ran out of them at some point in up to 36% of simulated games, depending on the settings.

### AI implications
The state is small and fully reproducible apart from dice. A seedable random source would make it testable (a technical task, not a design decision).

### Decisions
**D1** starting herd (empty, or something). **D2** should bank stock scale with player count? **D3** fixed or random first player.

---

## 2. Dice configurations and difficulty levels

### Current behaviour
Two 12-sided dice. Numbers are faces per die.

| Level | Die | Rabbit | Sheep | Pig | Horse | Cow | Fox | Wolf |
|---|---|---|---|---|---|---|---|---|
| Easy | green | 6 | 2 | 2 | 1 | | 1 | |
| Easy | red | 6 | 2 | 2 | | 1 | | 1 |
| Medium | green | 5 | 2 | 2 | 1 | | 2 | |
| Medium | red | 5 | 2 | 2 | | 1 | | 2 |

Exact odds per roll (verified):

| Event | Easy | Medium |
|---|---|---|
| Any predator | 16.0% | 30.6% |
| Fox / Wolf / both | 8.3% / 8.3% / 0.7% | 16.7% / 16.7% / 2.8% |
| Rabbit double, no predator | 25.0% | 17.4% |
| Sheep double / Pig double | 2.8% / 2.8% | 2.8% / 2.8% |
| Rabbit on at least one die, no predator | 66.7% | 52.1% |
| Sheep (same for Pig), no predator | 27.8% | 25.0% |
| Cow (same for Horse), no predator | 7.6% | 6.9% |

Difficulty changes **only the dice**: one Rabbit face becomes a predator face on each die.

### Sources
`constants/DiceConfig.js`, `utils/DiceRoller.js`, `MenuScene.js:264-297, 401-408`.

### Test coverage
**None** for dice contents, odds, `DiceRoller` or Medium. Browser tests force faces through `Math.random` on Easy.

### Inconsistencies and defects
- **Medium cannot be selected** (`MenuScene.js:297`): the button is disabled to look unselected, and disabled buttons
  ignore clicks.
- `GameController.rollDie` (line 198) is an unused placeholder with different odds (20% / 30% predators).
- `DiceRoller.js` uses `logger` without importing it, so an unknown difficulty would crash instead of falling back.
- The spinning animation shows random faces; the result is decided before it starts.

### History
Dice tables are unchanged since `37c0f9e` (9 December 2025). The line that disables the Medium button dates from
`0c3e3d8` (29 December 2025); older builds were not run.

### Balance implications
Medium is much harsher: predators are nearly twice as frequent. In simulation, median length on Medium was about 3 to
5 times that of Easy.

### AI implications
Odds are known and exact, so an AI can compute expected value and risk. Difficulty of the *dice* is separate from
strength of the *AI*; they should not share one setting.

### Decisions
**D4** keep two levels, and are these tables final? **D5** what should "difficulty" mean: dice only, or also other rules?

---

## 3. Breeding mechanics

### Current behaviour
Only when neither die shows a predator. `n` = number of that animal already owned.

- **Doubles:** gain `floor((n + 2) / 2)`, even with `n = 0`.
- **Different faces:** each die separately; gain `floor((n + 1) / 2)` if `n > 0`, otherwise nothing.
- A gain is limited to the bank's stock; any shortfall is lost, not owed.

| Owned `n` | 0 | 1 | 2 | 3 | 4 | 5 | 10 |
|---|---|---|---|---|---|---|---|
| Doubles | 1 | 1 | 2 | 2 | 3 | 3 | 6 |
| One die | 0 | 1 | 1 | 2 | 2 | 3 | 5 |

Examples:

| Herd | Roll | Result |
|---|---|---|
| empty | Rabbit + Rabbit | +1 Rabbit |
| empty | Rabbit + Sheep | nothing |
| 1 Cow | Cow + Rabbit | +1 Cow (nothing for Rabbit) |
| 4 Pig | Pig + Pig | +3 Pig |
| 10 Rabbit, bank has 1 | Rabbit + Cow | +1 Rabbit |

### Sources
`Logic.js:152-200`, `Logic.js:355-358` (`breedingGain`).

### Test coverage
Six cases in `logic.breeding.test.js`, plus bank limits in `edge.logic.test.js` and `logic.bank.test.js`. The tests pin
the current numbers; they do not show that those numbers are intended.

### Inconsistencies and defects
- How to Play, in all four languages, says only **doubles** breed. A single die breeds animals you own.
- The player sees no summary of what was gained.

### History
| Period | Doubles | One die, `n > 0` |
|---|---|---|
| `84fe507` (10 Dec 2025) | `max(floor(n/2), 1)` | `floor(n/2)` |
| 23 Dec (`07a2a06`, `b0f4f03`) | same; a bug briefly added `n + pairs` | same |
| `a4d2462` (30 Dec), current | `floor((n+2)/2)` | `floor((n+1)/2)` |

The commit message calls it a refactor, but it changed results and three test expectations. It is accepted into the
development baseline, **not** as a design decision (`RULES.md` section 4).

### Balance implications
New measurement. 20,000 seeded games per row; median rounds until someone holds the winning set.

| Players, level | Previous formula | Current formula |
|---|---|---|
| 2, Easy | 158 | 37 |
| 4, Easy | 95 | 26 |
| 2, Medium | over 600 (90% unfinished) | 147 |
| 4, Medium | over 600 (82% unfinished) | 80 |

**Limits of this measurement.** The simulated players use one simple strategy (one bank exchange per turn, never give
away the last of a winning animal) and **never trade with each other**. Real games will be shorter. Use it to compare
rules, not to predict length. The direction was the same in every configuration, with and without buying dogs.

Also: seat 1 won about half of finished 2-player games (49.5%), so no clear first-player advantage appeared.

Under either formula Cow and Horse never come from doubles, and the first one must be exchanged or traded for.

### AI implications
The formulas make odd or even herd sizes matter. With the current formula a single animal already earns from one die,
so "keep one of each" is a strong, easy policy.

### Decisions
**D6** which formula (previous, current, or another)? **D7** is single-die breeding intended? **D8** what target game
length? (This gives D6 a measurable criterion.) **D9** should Cow and Horse be obtainable by breeding from nothing?

---

## 4. Predator attacks and guard dogs

### Current behaviour
If either die shows a predator, **nobody breeds**, including the animal on the other die.

| Roll | With matching dog | Without |
|---|---|---|
| Fox | lose 1 Foxhound, keep everything | lose **all** Rabbits |
| Wolf | lose 1 Wolfhound, keep everything | lose **all** Rabbits, Sheep, Pigs, Cows |
| Fox and Wolf | each resolved separately, Fox first | each resolved separately |

Horses and dogs are never eaten. Eaten animals return to the bank. A used dog does **not**: it leaves the game (verified).

| Herd | Roll | After |
|---|---|---|
| 8 Rabbit, 2 Sheep | Fox | 0 Rabbit, 2 Sheep |
| 8 Rabbit, 1 Foxhound | Fox | 8 Rabbit, 0 Foxhound |
| 8 Rabbit, 2 Sheep, 1 Horse, 1 Foxhound | Fox + Wolf | 1 Horse only (the Foxhound saves the Rabbits from the Fox, then the Wolf takes them) |

### Sources
`Logic.js:129-150, 203-244, 272-294`.

### Test coverage
Six cases in `logic.predators.test.js`, dog protection in `edge.logic.test.js`, and one browser test (buy Foxhound, lose
it to a Fox). No test that a used dog stays out of the bank.

### Inconsistencies and defects
- **No message** says a predator struck or a dog was spent. Only the numbers change, behind the dice overlay.
- How to Play says dogs "protect", not that the dog is lost.
- Supply is finite: after 4 Fox blocks and 2 Wolf blocks in one game, that protection is gone for everyone. Nothing says so.
- The overflow-culling branch cannot occur in normal play, because animals are conserved; only tests reach it.

### History
- `84fe507`: a predator did **not** stop breeding (the early return never triggered).
- `c36e4a9` (23 Dec): predator ends the roll; both predators handled together.
- `e5bf1d0` (23 Dec): culling when the bank is full.
- Used dogs have never returned to the bank.

### Balance implications
- A Wolf can erase most of a game's progress. Horses are the only safe store of value.
- A Wolfhound costs 1 Cow and works once; only 2 exist. The first players to buy them deny the others.
- Buying dogs did not shorten simulated games much with the simple strategy.
- You may exchange **before** rolling, so a player can buy insurance or move value out of danger first.

### AI implications
Needs a risk model: value at risk times 8.3% or 16.7%. Remaining dog supply is visible through the bank and matters.

### Decisions
**D10** does a used dog return to the bank? **D11** should predators cancel all breeding? **D12** is losing *all*
exposed animals intended? **D13** what must the player be told after a roll?

---

## 5. Bank exchanges

### Current behaviour
At most **one** exchange per turn, before or after rolling. One row, once; no multiples or change.

| Upgrade | Downgrade |
|---|---|
| 6 Rabbit → 1 Sheep | 1 Sheep → 6 Rabbit |
| 2 Sheep → 1 Pig | 1 Pig → 2 Sheep |
| 3 Pig → 1 Cow | 1 Cow → 3 Pig |
| 2 Cow → 1 Horse | 1 Horse → 2 Cow |
| 1 Sheep → 1 Foxhound | 1 Foxhound → 1 Sheep |
| 1 Cow → 1 Wolfhound | 1 Wolfhound → 1 Cow |

Rabbit values implied by the table: Sheep 6, Pig 12, Cow 36, Horse 72, Foxhound 6, Wolfhound 36. The bank must hold
the whole amount. A failed attempt does not use up the turn's exchange.

### Sources
`constants/ExchangeRates.js`, `Logic.js:296-348`, `BankTradeModal.js`, `GameScene.js:392`.

### Test coverage
All 12 rows (`logic.bank.exchanges.test.js`), shortage and unknown pair, once-per-turn (`edge.logic.test.js`), one
browser test.

### Inconsistencies and defects
- The rate line in the window shows fox and wolf icons for Foxhound and Wolfhound (`BankTradeModal.js:349`).
- Downgrades are not listed in How to Play.
- `isValidTradeRatio` allows multiples but nothing calls it.

### History
An earlier table (`84fe507`) had direct jumps (for example 48 Rabbit to 1 Horse) and different dog prices; it and a
second, upgrades-only table were removed in `c8542ed`. The current table with downgrades dates from `37c0f9e`. The
once-per-turn limit dates from `198fe2b`.

### Balance implications
- Rates are symmetrical, so there is no profit loop, and value can be parked and recovered.
- Getting a Horse takes several turns of single exchanges, which limits how fast a rich player can finish.
- Player trades have no limit, so they are the way around this limit (two friendly players can swap freely).

### AI implications
At most 12 choices plus "none", twice in a turn (before or after the roll). Easy to search.

### Decisions
**D14** keep the one-per-turn limit? **D15** exchange before the roll allowed? **D16** confirm the rate table.

---

## 6. Player-to-player trading

### Current behaviour
- The current player offers N of one animal (up to the number owned) for M of another (1 to 20) to **one** player.
- All seven types, any ratio. Unlimited offers. Does not use the bank exchange.
- Nothing is reserved: the same animals can back several offers and can be eaten or spent.
- Only the target can accept or reject, on the target's own turn. The sender cannot cancel.
- Accepting swaps both sides or does nothing.
- At **every** End Turn, offers are deleted if expired, **or** the sender no longer holds the offered animals, **or**
  the target does not currently hold the wanted ones. A warning appears without saying which offer.

Expiry: an offer made on turn `T` can be accepted while `current turn - T < expiry`. Chances the target gets to accept
(verified), for targets 1, 2, 3 seats after the sender:

| Expiry | 2 players | 3 players | 4 players |
|---|---|---|---|
| 3 | 1 | 1, 1 | 1, 1, **0** |
| 4 | 2 | 1, 1 | 1, 1, 1 |
| 5 (default) | 2 | 2, 1 | 1, 1, 1 |
| 7 | 3 | 2, 2 | 2, 2, 1 |

### Sources
`core/ExchangeManager.js`, `core/ExchangeRequest.js`, `Logic.js:46-101`, `GameController.js:142-190`,
`PlayerTradeModal.js`, `GameScene.js:361-555`.

### Test coverage
Posting, expiry, acceptance, invalidation and pruning (`exchange.logic.test.js`, `edge.exchange.manager.test.js`); one
browser test for offer and accept. **No test** for reject, for expiry in a real turn sequence, or for the deletion of
offers the target cannot yet pay.

Weak tests: `exchange.logic.test.js` passes `expiryTurn` instead of `expiryTurns` (so no expiry applies) and passes a
herd where a function is expected. They pass without exercising what their arguments suggest.

### Inconsistencies and defects
- **An offer to a player who does not yet hold the wanted animals is deleted when the sender ends the turn.** The
  target never sees it (verified).
- **With 4 players and expiry 3, an offer to the player seated before the sender is never visible** (verified).
- The core does not check that the acceptor is the target, that amounts are whole numbers, that names are real animals,
  or that the target exists. Only the window prevents these.
- The window shows literal `{player}` and has overlapping controls. About three offer cards fit; more run off screen.
- Turns left are calculated but not shown.
- The core can treat "bank" (index 99) as a trade target; nothing uses this path.

### History
Posting and acceptance date from `c8542ed` / `1f2e0e4`. Pruning at End Turn gained its warning in `f3d3051` (29 Dec
2025), which also moved it after the victory check.

### Balance implications
- Any ratio is allowed, including very lopsided ones, so players can help a friend or gang up on a leader.
- Dogs can be traded, which spreads a finite supply.
- Unlimited, unreserved offers cost the sender nothing.
- Deleting unpayable offers means you can only ask for what the target already has.

### AI implications
The largest part of AI work: valuing offers, deciding what to propose, and resisting exploitation. The offer space is
very large. An AI needs limits (D19) and the core needs to validate offers itself. See also section 7.

### Decisions
**D17** may an offer survive while the target cannot pay? **D18** should expiry count turns or rounds? **D19** limit
offers per turn, and reserve offered animals? **D20** may the sender cancel?

---

## 7. Information visibility

### Current behaviour

| Information | Shown on screen |
|---|---|
| Current player's herd | yes |
| Other players' herds | no |
| Bank stock | yes, always |
| Pending offers, all of them | yes, to whoever is at the screen |
| Accept and reject buttons | only on offers to the current player |
| Dice result | faces, for 1.5 s |
| What the roll changed, or whose dog was used | not stated |

This is one shared screen, so every player can watch every turn.

Ways to learn a hidden herd:

1. **Arithmetic.** Another player's animals = maximum − bank − your own (with 2 players this is exact, apart from used
   dogs, which you can count as they happen).
2. **Probing.** Offer 1 Rabbit for N Pigs, then end the turn. If the warning appears, the target has fewer than N
   (verified). It costs nothing and can be repeated.

### Sources
`GameScene.js:162-235, 319-359, 437-534`, `GameController.js:48-94` (`getPublicState` includes every herd),
`ExchangeManager.js:57-85`.

### Test coverage
None.

### Inconsistencies and defects
- The screen suggests herds are private while the bank and warnings reveal them. Whether this is intended is undocumented.
- `getPublicState` is not limited to public information.

### History
No commit or document states a visibility rule.

### Balance implications
Attentive players know more than casual ones. Trading decisions change a lot between open and hidden herds.

### AI implications
**Must be decided before AI work.** If herds are hidden, the AI must receive a filtered view, or it can cheat without
anyone noticing. If open, showing them to humans is fairer.

### Decisions
**D21** are herds public or private? (If private: what about arithmetic and probing?)

---

## 8. Turn lifecycle

### Current behaviour

| Step | Required | Limit | Notes |
|---|---|---|---|
| Bank exchange | no | 1 per turn | before or after rolling |
| Make, accept, reject offers | no | none | before or after rolling |
| Roll | yes | 1 | |
| End Turn | yes | | checks victory; if none, prunes offers, then next player |

No time limit, no pass or skip, no resign.

### Sources
`Logic.js:41-44, 84-119, 121-127`, `GameScene.js:387-400, 644-710`, `GameMenuModal.js`.

### Test coverage
Rotation, turn number, double roll, wrong player, reset (`turn.handling.test.js`, `edge.logic.test.js`); browser tests
for input lock during windows and dice.

### Inconsistencies and defects
- Only the screen requires a roll before End Turn; the core does not.
- How to Play lists roll, then trade, then end. Trading first is also allowed.
- Herd numbers update while the dice are still spinning.
- No handover screen: the next player's herd appears immediately.

### History
Turn state added in `198fe2b` (23 Dec 2025); order unchanged since.

### Balance implications
Trading before the roll lets a player reduce risk before taking it.

### AI implications
A turn is a short sequence of actions, which suits an AI. It needs a turn driver, a way to show AI moves, and locked
human input (`docs/TASK001-assessment.md` section 6).

### Decisions
**D22** which actions are allowed before the roll (ties to D15), and should the core enforce the order?

---

## 9. Victory conditions and evaluation timing

### Current behaviour
- Set: at least 1 Rabbit, Sheep, Pig, Cow and Horse. Dogs not needed.
- Checked **only** when the current player presses End Turn, **only** for that player.
- On a win the turn does not pass, nothing is shown, and the player can keep acting. End Turn repeats it (verified).

| Situation | Outcome |
|---|---|
| Complete the set by rolling or exchanging on your turn | win at End Turn |
| Receive the last animal because your offer was accepted on another turn | nothing yet; on your turn you must roll first |
| ...and that roll shows a predator without a matching dog | set may be lost (up to 16% Easy, 31% Medium) |
| Two players hold complete sets | the first to end a turn wins |
| Give away a set animal after the win (nothing stops you) | next End Turn no longer wins |

### Sources
`Logic.js:84-89, 350-353`, `constants/Constants.js`, `GameController.js:183-190`, `GameScene.js:640`.

### Test coverage
`victory.conditions.test.js`, `turn.victory.detection.test.js`, three cases in `edge.logic.test.js`. **No test** for what
happens after a win, because nothing does.

### Inconsistencies and defects
- **No end of game** (`onVictory` only logs).
- No draw, ranking or end for a game that never finishes.

### History
Added in `198fe2b` and never changed. A victory screen has never existed.

### Balance implications
- Checking at End Turn lets a player who completes the set out of turn be stopped by the dice.
- It also means the accepting player can finish first when one trade completes both sets.

### AI implications
The AI needs a definite terminal state. Timing changes what a good trade is: giving an opponent their last animal is
safer if they must survive a roll first.

### Decisions
**D23** when is victory checked, and for whom? What happens after a win (end the game, or play on for places)?

---

## Decision table

No recommendation is implied by the order of the options.

| ID | Question | Current | Options |
|---|---|---|---|
| D1 | Starting herd | empty | empty / fixed starter animals |
| D2 | Bank stock by player count | fixed | fixed / scaled |
| D3 | First player | seat 1 | seat 1 / random / chosen |
| D4 | Dice tables and levels | Easy, Medium | keep / change tables / one level |
| D5 | Meaning of difficulty | dice only | dice only / more rules |
| D6 | Breeding formula | current | **Decided:** current formula |
| D7 | Single-die breeding | yes | **Decided:** keep single-die breeding |
| D8 | Target game length (rounds) | undefined | **Decided:** provisional targets, see above |
| D9 | Cow and Horse from nothing | no | no / yes |
| D10 | Used guard dog | removed | removed / returns to bank |
| D11 | Predator cancels all breeding | yes | yes / other die still breeds |
| D12 | Predator takes | all exposed animals | all / part |
| D13 | Feedback after a roll | none | summary of gains and losses / other |
| D14 | Bank exchanges per turn | 1 | 1 / more / unlimited |
| D15 | Exchange before rolling | allowed | allowed / after roll only |
| D16 | Exchange rates | table in section 5 | confirm / change |
| D17 | Offer the target cannot yet pay | deleted | deleted / kept until expiry |
| D18 | Expiry unit | player turns | turns / rounds / guarantee one chance |
| D19 | Offer limits and reservation | none | limit per turn / reserve animals / none |
| D20 | Sender cancels offer | no | no / yes |
| D21 | Herd visibility | hidden on screen, derivable | open / private |
| D22 | Actions before the roll | trade and exchange | any / none; enforced in core or not |
| D23 | Victory timing and after a win | End Turn; no end | **Decided:** immediate, joint winners, game ends |
| D24 | Trade between which assets | any of seven, any ratio | keep / forbid dogs / restrict ratios |

### Suggested order for the remaining decisions
1. **D4, D5** (Medium misses the D8 targets by a wide margin).
2. **D10 to D13** predators, dogs and feedback.
3. **D21**, then **D17 to D20, D24** trading.
4. **D14 to D16, D22** exchange and turn.
5. **D1 to D3, D9.**

## Defects that do not depend on a design choice

These seem wrong under any answer. Confirm, and they can be planned as fixes.

| Defect | Section |
|---|---|
| Medium cannot be selected | 2 |
| How to Play omits single-die breeding and the loss of a used dog (wording depends on D7, D10) | 3, 4 |
| Bank window shows fox and wolf icons for the dog rates | 5 |
| Literal `{player}` and overlapping controls in the trade window | 6 |
| Core accepts invalid or non-target trades | 6 |
| Missing `logger` imports | 2 |
| Doubled listeners after returning to the menu | 1 |
| Weak arguments in `exchange.logic.test.js` | 6 |

## Proposed next steps

Suspended with the project. See `STATUS.md` for how to resume.

1. Discuss and record the remaining decisions.
2. Rewrite `RULES.md` as the canonical specification, with numbered rules and examples.
3. You approve it. Only then plan implementation, with tests traced to rule numbers.

A seeded simulation can be rerun for any proposed formula or table before you decide.
