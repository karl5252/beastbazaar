# Beast Bazaar: rules as currently implemented (DRAFT)

Describes branch `cleanup`, version 1.5.9. This is a
description, not a specification: nothing here says how the game *should* work.

Labels: **[I]** implemented behaviour, **[D]** what in-game text says, **[!]** inconsistency or likely defect.

## 1. Setup

- **[I]** 2 to 4 players, hot-seat. Default names Farmer1 to Farmer4, editable (max 12 characters).
- **[I]** Difficulty: Easy (default) or Medium. Trade offer expiry: 3 to 7 turns (default 5).
- **[I]** Every player starts with no animals. Player 1 starts. The turn counter starts at 0.
- **[!]** Medium cannot be selected in the menu. Its button is disabled to show "not selected", and disabled buttons ignore clicks.

## 2. Animals and bank stock

| Animal | Bank stock (also the maximum) | Needed to win |
|---|---|---|
| Rabbit | 60 | yes |
| Sheep | 24 | yes |
| Pig | 20 | yes |
| Cow | 12 | yes |
| Horse | 4 | yes |
| Foxhound | 4 | no |
| Wolfhound | 2 | no |

Fox and Wolf exist only as dice faces.

## 3. Dice

Two 12-sided dice are rolled together.

| Difficulty | Die | Rabbit | Sheep | Pig | Horse | Cow | Fox | Wolf |
|---|---|---|---|---|---|---|---|---|
| Easy | green | 6 | 2 | 2 | 1 | | 1 | |
| Easy | red | 6 | 2 | 2 | | 1 | | 1 |
| Medium | green | 5 | 2 | 2 | 1 | | 2 | |
| Medium | red | 5 | 2 | 2 | | 1 | | 2 |

Chance of at least one predator per roll: about 16% on Easy, 31% on Medium.

## 4. Breeding

Applies only when neither die shows a predator.

- **[I] Doubles:** you gain `floor((owned + 2) / 2)` of that animal, so at least 1 even if you own none.
- **[I] Two different animals:** each die is handled separately. If you own at least one of that animal you gain
  `floor((owned + 1) / 2)`. If you own none you gain nothing.
- **[I]** Gains are limited to what the bank holds.
- **[I]** Horse is only on the green die and Cow only on the red, so a player's first Horse or Cow can only come from a trade.
- **[!] [D]** How to Play says "Roll doubles to breed". A single die also breeds animals you already own.

### Open design decision: breeding formula (gameplay balance risk)

**Status: open.** Commit `a4d2462` changed both formulas. It is accepted as part of the historical development
baseline, which is **not** approval of these rules as the final game design. `n` is the number already owned.

| Roll | Previous formula | Current formula | Difference |
|---|---|---|---|
| Doubles | `max(floor(n/2), 1)` | `floor((n+2)/2)` | +1 whenever `n` is 2 or more |
| One die of that animal, `n > 0` | `floor(n/2)` | `floor((n+1)/2)` | +1 whenever `n` is odd |

| `n` | 0 | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|
| Doubles, previous → current | 1 → 1 | 1 → 1 | 1 → 2 | 1 → 2 | 2 → 3 | 2 → 3 |
| One die, previous → current | none | 0 → 1 | 1 → 1 | 1 → 2 | 2 → 2 | 2 → 3 |

Gains are limited by bank stock in both.

**Risk:** the current formulas never give less and often give more. In particular, a single animal can now breed from
one die. Faster herd growth is likely to shorten games and drain the bank sooner; this has not been measured.

**Resolution:** decide in the canonical rules review, then validate the approved mechanics with deterministic tests and
simulations.

## 5. Predators and guard dogs

- **[I]** If either die shows a predator, nobody breeds that turn, including the animal on the other die.
- **[I] Fox:** if you have a Foxhound you lose one Foxhound and nothing else. Otherwise you lose all Rabbits.
- **[I] Wolf:** if you have a Wolfhound you lose one Wolfhound and nothing else. Otherwise you lose all Rabbits, Sheep, Pigs and Cows.
- **[I]** Horses and dogs are never eaten. Both predators can appear in one roll; Fox is resolved first.
- **[I]** Eaten animals go back to the bank (any excess over the bank maximum is discarded).
- **[!]** A dog used up as protection does **not** go back to the bank. It leaves the game, so protection is finite:
  4 Foxhounds and 2 Wolfhounds per game.
- **[D]** How to Play says dogs "protect", without saying the dog is lost.

## 6. Bank exchange

At most **one** exchange per turn, before or after rolling. One exchange is one row, once.

| Give | Get | Reverse |
|---|---|---|
| 6 Rabbit | 1 Sheep | 1 Sheep → 6 Rabbit |
| 2 Sheep | 1 Pig | 1 Pig → 2 Sheep |
| 3 Pig | 1 Cow | 1 Cow → 3 Pig |
| 2 Cow | 1 Horse | 1 Horse → 2 Cow |
| 1 Sheep | 1 Foxhound | 1 Foxhound → 1 Sheep |
| 1 Cow | 1 Wolfhound | 1 Wolfhound → 1 Cow |

- **[I]** No other pairs, no multiples, no partial exchange. The bank must hold the full amount requested.
- **[!]** The in-game rate line shows fox and wolf icons for what are Foxhound and Wolfhound exchanges.

## 7. Player-to-player trading

- **[I]** The current player offers N of one animal (up to the number owned) for M of a different animal (1 to 20)
  to one other player. Any of the seven animal types, at any ratio.
- **[I]** Any number of offers per turn. They do not use up the bank exchange.
- **[I]** Offering does not reserve animals. They can still be spent or eaten.
- **[I]** The target can accept or reject only during their own turn. The sender cannot cancel.
- **[I]** Accepting swaps both sides at once, or fails entirely if either side no longer has the animals.

### Offer lifecycle and expiry

- **[I]** A "turn" is one player's turn, not a full round.
- **[I]** An offer stays open while `current turn - turn created < expiry`.
- **[I]** At every End Turn, offers are removed if expired, **or** the sender lacks the offered animals, **or** the target
  lacks the wanted animals. A warning message is shown.
- **[!]** Because of the last condition, an offer to a player who does not yet have the wanted animals is deleted when the
  sender ends their turn. The target never sees it.
- **[!]** The core does not check that the player accepting is the target. Only the UI restricts this.
- **[!]** The core does not validate the target number, whole-number amounts or animal names. A target that does not exist
  causes a crash. The UI never sends these values.
- **[I]** Remaining turns are calculated but not shown. Only about three offer cards fit on screen.

## 8. Turn lifecycle

1. **Roll** (required). Once per turn.
2. **Optionally**, before or after rolling: one bank exchange; any number of offers, accepts and rejects.
3. **End Turn.** Victory is checked first; if there is no winner, offers are pruned and play passes to the next player.

- **[D]** How to Play lists roll, then trade, then end. Trading before rolling is also allowed.
- **[!]** Only the UI requires a roll before End Turn; the core does not.

## 9. Victory

- **[I]** At least one each of Rabbit, Sheep, Pig, Cow and Horse.
- **[I]** Checked only when the current player presses End Turn, and only for that player.
- **[I]** A player who completes the set during someone else's turn (their offer was accepted) wins only at the end of
  their own next turn, after a compulsory roll in which predators can take the animals away.
- **[!] There is no end of game.** A win is only written to the log. No message appears, the turn does not pass, and the
  player can still act. Pressing End Turn again just repeats the unseen victory.

## 10. Documentation sources

The detailed rules are only in the in-game How to Play window and bank rate text. `readme.md` on `master`
(not yet on `cleanup`) gives an outline:

- **[D]** 2 to 4 players, hot-seat; be the first to collect one each of Rabbit, Sheep, Pig, Cow and Horse.
- **[D]** A turn is roll, trade with the bank or players, end. Predators remove part of a herd, dogs protect, offers expire.
- **[D]** "Rolling doubles grants animals based on your current herd." **[!]** As in-game, this omits single-die breeding.
- **[D]** "Rules are inspired by classic designs, but adapted and simplified."
- **[!]** It lists keyboard input (the game handles none) and `npm run dev` (the script is `npm start`).

## 11. Decisions needed

1. Should a used-up dog return to the bank?
2. Should an offer survive when the target cannot currently pay it?
3. Should victory be immediate, or stay at End Turn? Should players other than the current one be able to win?
4. Is one bank exchange per turn, with unlimited player trades, intended?
5. Should trading be allowed before rolling?
6. Which breeding formula is final, previous or current? See section 4.
