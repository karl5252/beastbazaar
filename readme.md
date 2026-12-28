
# Beast Bazaar

> ## SHELVED – INDEFINITELY
> This project is no longer being developed (December 2026). The project fulfilled its original purpose, and
> development resources are now allocated to other projects. The game is **incomplete**: see
> [Known limitations](#known-limitations).

## Project Status

- **History:** originally developed in Python, then ported to JavaScript and Phaser as a personal proof of concept and
  learning exercise.
- **Last historical release:** v1.5.9.
- **Last verified recovery baseline:** `6b814e0`.
- **Recovery:** TASK001–003 completed, TASK004 suspended, TASK005–013 deferred indefinitely.
- **Preserved research:** [docs/STATUS.md](https://github.com/karl5252/beastbazaar/blob/c2541cd2ee11de71e59029cb8c36c8660a814e40/docs/STATUS.md), on the `design/TASK004-canonical-rules` branch at commit
  `c2541cd`. That branch is not merged into `master`.

---

**Beast Bazaar** is a local multiplayer, turn-based strategy game inspired by classic animal-breeding board games.

The project serves as both a playable game and a **proof of concept for clean game architecture**, separating core game logic from presentation and input handling.

Built with **Phaser 3** and modern JavaScript.

Play Online: https://weeangusmcdread.itch.io/beast-bazaar

---

## Game Overview

- **Genre:** Turn-based strategy, party game  
- **Players:** 2–4 (local co-op / hotseat)  
- **Platform:** PC (Browser)  
- **Input:** Mouse / Keyboard  
- **Audio:** Not yet implemented (planned for future update)

### Objective
The intended goal is to be the first player to collect **at least one of each animal**:
- Rabbit
- Sheep
- Pig
- Cow
- Horse

The game announces a player who holds the full set, but it does not end.

---

## Gameplay

Each turn, a player can:

1. **Roll the dice** to breed animals  
2. **Trade** with the bank or other players  
3. **End the turn**

### Key Mechanics
- Rolling doubles grants animals based on your current herd
- Predators can wipe out parts of your herd
- Dogs protect against specific predators
- Trades expire after a configurable number of turns

Rules are inspired by classic designs, but adapted and simplified for a digital format.

---

## Architecture

This project focuses heavily on **clean separation of concerns**:

Game Logic
↓
Game Controller ↔ Game Scene (UI)


- **Logic layer**  
  Pure game rules, no rendering, no Phaser dependencies

- **GameController**  
  Acts as the single mutation gateway and event dispatcher

- **Scenes / UI**  
  Responsible only for presentation and user input

This makes the game:
- easier to test
- easier to refactor
- easier to extend or reskin

---

## Tech Stack

- **Phaser 3**
- **Vite**
- **JavaScript (ES modules)**
- Local state & event-driven updates

---

## Implemented and Not Implemented

### Implemented
- Local hot-seat play for 2–4 players
- Dice breeding, predators and guard dogs (Easy difficulty)
- Bank exchanges
- Trade offers between players, with a configurable expiry (with defects, see below)
- Game screens and user interface
- Unit and browser tests with a local quality gate

### Known limitations
- **No game-over handling:** a winning player is announced, but play continues.
- **Medium difficulty is unavailable:** it cannot be selected in the menu.
- **Incomplete roll feedback:** the game does not say what a roll did, including predator losses.
- **Trading defects:** an offer can be removed before the other player sees it, and the trade window has text and
  layout faults.
- **Canonical rules unresolved:** [RULES.md](RULES.md) is an earlier draft with known errors, not a specification.

The full list of defects and open design decisions is in [docs/STATUS.md](https://github.com/karl5252/beastbazaar/blob/c2541cd2ee11de71e59029cb8c36c8660a814e40/docs/STATUS.md).

### Not implemented (deferred indefinitely)
- AI opponents
- Migration to Phaser 4
- Planned mobile improvements
- Sound effects and music

---

## Running Locally

Needs Node `^20.19.0 || >=22.12.0`.

```bash
npm ci
npm run dev
```

To build:

```bash
npm run build
```

`npm run build` increases the build number and empties `dist/`. Move anything you want to keep out of that folder first.

---

## Resuming Development

1. Read the preserved [project status and resume instructions](https://github.com/karl5252/beastbazaar/blob/c2541cd2ee11de71e59029cb8c36c8660a814e40/docs/STATUS.md), which lead to the TASK004 rules
   review and simulation results.
2. Follow the [local quality gate instructions](docs/TESTING.md):

```bash
npm ci
npx playwright install chromium
npm run verify
```

Run the gate before changing anything, to find out what has aged.

---

### License & Inspiration

This project is inspired by classic animal trading and breeding board games, but is an original implementation with modified rules and mechanics.

All code and assets in this repository are original unless stated otherwise.

### Notes

Beast Bazaar is intentionally small in scope.
It remains as a shelved proof of concept and a reference project, not a live service.

If you’re reading this for the architecture:
that part is very much the point.
