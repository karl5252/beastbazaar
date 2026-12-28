# TASK004: exploratory balance simulation

28 December 2026. Tables: [task004-simulation-results.md](task004-simulation-results.md) (generated, do not edit).

**The simulated players are not a model of human players or of a future AI.** They are fixed, simple rules used to
compare settings under identical conditions.

## Second comparison: not completed

A comparison of four dice configurations, two guard dog rules and three bank exchange rules was started with
`scripts/simulation/dice-comparison.mjs` and stopped when the project was shelved. Only a 200-game smoke test finished
([task004-dice-results-PARTIAL.md](task004-dice-results-PARTIAL.md)). It is **partial and unverified**, and nothing
below is based on it. The rest of this document describes the first, completed comparison.

## How to reproduce

```bash
node scripts/simulation/simulate.mjs --games 20000 --seed 12345 --out docs/task004-simulation-results.md
```

About 6 minutes. Two runs with these arguments produced identical files (Node 20.19.0). The script is not part of the game
or of `npm run verify`. It imports the production `Logic`, dice tables and bank rates, and modifies none of them.

## Setup

- 24 configurations: Easy and Medium; 2, 3 and 4 players; four strategies. 20,000 games each.
- Game `i` uses dice seed `12345 + i × 7919` in every configuration (mulberry32). Play diverges once strategies differ.
- A game stops at the first winner, or at 1,000 rounds ("unfinished").
- Offer expiry is 5 turns, the menu default.
- Every run checks that animals are conserved (bank + herds + used dogs = starting stock).

### Rules applied
Current breeding formula with single-die breeding (D6, D7). **Victory is checked after every completed roll, exchange and
accepted offer, for every player affected (D23).** The game itself does not do this yet; the script applies it.

## Strategy

Each turn: roll, answer offers (trading strategies), make at most one bank exchange, post at most one offer (trading
strategies), end the turn.

**Bank exchange**, first that applies, never giving away the last Rabbit, Sheep, Pig, Cow or Horse:

1. obtain a missing winning animal, hardest first (Horse, Cow, Pig, Sheep, Rabbit);
2. *(dog strategies)* buy a Foxhound, then a Wolfhound, if none is owned;
3. move spare animals one step up, towards a missing animal higher in the chain.

**Trading** *(trade strategies)*: ask another player for a missing winning animal they have to spare, paying spares of
equal bank value. A player accepts **any** offer that costs only spares, whether or not it helps them, and rejects the
rest. One open offer per player.

| Name | Buys guard dogs | Trades |
|---|---|---|
| plain | no | no |
| dogs | yes | no |
| trade | no | yes |
| dogs+trade | yes | yes |

## Assumptions and limitations

- **Trading is barely exercised.** Even with generous acceptance, there was less than one trade per game on average
  (0.2 to 0.9). Requiring both sides to gain a missing animal produced one offer in 2,000 four-player games, so that rule
  was dropped. These results say little about negotiation, lopsided trades, alliances or blocking a leader.
- **Joint winners never occurred** (0 games in 480,000). This does not show they are impossible: a unit test of the rule
  must construct the case.
- Strategies see every herd when posting offers, which assumes an answer to D21.
- Players do not exchange before rolling, sell dogs, downgrade on purpose, hoard, or react to opponents.
- All seats use the same strategy, so seat results say nothing about skill differences.
- Length is in rounds. Minutes were not measured.
- A *turn without growth* is a turn whose roll added no animal. Exchanges and trades are not counted as growth.
- A *dry run* is consecutive turns of one player without growth; the table gives the longest per game.
- "Bank ran out" means the bank held none of that animal at some moment, even if some came back later.
- The earlier comparison of the previous and current breeding formulas (`task004.md` section 3) used a separate one-off
  script and is not reproduced here.

## Results in brief

### Length against D8

Median (P50) rounds, range across the four strategies:

| Players | D8 target | Easy median | Easy P90 | Easy P95 | Medium median |
|---|---|---|---|---|---|
| 2 | 25–40 | 37–40 | 83–88 | 101–110 | 142–146 |
| 3 | 20–35 | 30–34 | 61–63 | 73–77 | 102–104 |
| 4 | 20–30 | 26–30 | 51–52 | 60–63 | 79–80 |

- **Easy medians are inside the targets.** 2 and 4 players sit near or at the upper end.
- **Easy spread is wide.** Only 30% to 49% of individual games land in the target range; 36% to 50% run longer. The
  slowest tenth takes about 1.7 to 2.2 times the upper target, or more.
- **Medium misses by a wide margin**: 85% to 90% of games exceed the range, and a few 2-player games never finish.
- Minutes: the D8 figures imply roughly 17 to 20 seconds per turn. At 18 seconds, the Easy median is about 22, 27 and 31
  minutes for 2, 3 and 4 players; the 2-player P90 is about 53 minutes. Turn duration is an assumption.

### Turns without growth
36% to 38% of turns on Easy and 58% to 59% on Medium add nothing from the roll. The median game contains a dry run of
7 to 8 turns for some player on Easy, and 15 to 16 on Medium.

### Bank stock
Only Rabbits and guard dogs run out in any meaningful number. Without dogs, Rabbits run out in 8% to 10% of Easy games.
With dogs it is 34% to 37%, and about 24 animals of breeding gain are forfeited per game instead of 3. The difference is
observed; its cause was not isolated.

### Guard dogs (dog strategies)

| | Easy | Medium |
|---|---|---|
| Foxhounds bought / used per game | 3.4–3.8 / 2.6–2.8 | 3.8–3.9 / 3.7 |
| All 4 Foxhounds gone | 35%–37% | 84%–85% |
| Wolfhounds bought / used per game | 1.3–1.4 / 0.5 | 1.5 / 1.0 |
| Both Wolfhounds gone | 12%–13% | 37% |

Buying dogs raises P10 (slower fast games), lowers P90 a little, and moves the median by only a few rounds.

### Predator losses (all players together, per game)
Easy: 15 to 22 attacks, taking about 31 to 44 Rabbits, 5 to 7 Sheep, 4 to 6 Pigs and 1 Cow. Medium: 129 to 144 attacks,
mostly because games are so much longer.

### Starting position
No meaningful advantage. The largest is seat 1 in 2-player Easy, 51% against 49%.
