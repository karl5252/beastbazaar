// Exploratory balance simulation for TASK004. NOT part of the game or the quality gate.
// Usage: node scripts/simulation/simulate.mjs [--games 20000] [--seed 12345] [--out file.md]
//
// It drives the real Logic class and changes nothing in it. One approved rule is not implemented in
// the game yet, so it is applied here: decision D23, victory is evaluated after every completed
// action for every player that action affected. See docs/task004-simulation.md.
import fs from 'node:fs';
import {breedingGain, checkVictoryCondition, Logic} from '../../src/game/core/Logic.js';
import {PlayerState} from '../../src/game/core/PlayerState.js';
import {BANK_MAX} from '../../src/game/constants/BankConfig.js';
import {DICE_CONFIG} from '../../src/game/constants/DiceConfig.js';
import {EXCHANGE_RATES} from '../../src/game/constants/ExchangeRates.js';
import {WIN_REQUIREMENTS as SET} from '../../src/game/constants/Constants.js';

const arg = (name, fallback) => {
    const i = process.argv.indexOf(`--${name}`);
    return i > 0 ? process.argv[i + 1] : fallback;
};
const GAMES = Number(arg('games', 20000));
const SEED = Number(arg('seed', 12345));
const OUT = arg('out', null);
const ROUND_LIMIT = 1000;
const TRADE_EXPIRY = 5; // the menu default
const TARGET = {2: [25, 40], 3: [20, 35], 4: [20, 30]}; // decision D8, rounds (provisional)

const ANIMALS = Object.keys(BANK_MAX);
const VALUE = {Rabbit: 1, Sheep: 6, Pig: 12, Cow: 36, Horse: 72}; // implied by the bank rates
const RATES = Object.entries(EXCHANGE_RATES).map(([key, r]) => {
    const [from, to] = key.split('->');
    return {from, to, ...r};
});
const STRATEGIES = [
    {name: 'plain', dogs: false, trade: false},
    {name: 'dogs', dogs: true, trade: false},
    {name: 'trade', dogs: false, trade: true},
    {name: 'dogs+trade', dogs: true, trade: true},
];

/** mulberry32: small, fast, seedable. */
function rng(seed) {
    let s = seed >>> 0;
    return () => {
        s = (s + 0x6D2B79F5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const faces = (die) => Object.entries(die).flatMap(([face, n]) => Array(n).fill(face));
const surplus = (herd, animal) => herd[animal] - 1;

/** One bank exchange, never giving away the last of a winning animal. */
function exchange(g, strategy, stats) {
    const herd = g.getCurrentPlayer().herd;
    const bank = g.bankHerd.herd;
    const ok = (r) => herd[r.from] - r.give >= (SET.includes(r.from) ? 1 : 0) && bank[r.to] >= r.get;
    const go = (r) => {
        if (!r || !g.exchangeWithBank(r.from, r.to).ok) return false;
        if (r.to in stats.dogsBought) stats.dogsBought[r.to] += r.get;
        return true;
    };
    // 1. get a missing animal, hardest first
    for (const a of [...SET].reverse()) {
        if (herd[a] === 0 && go(RATES.find((r) => r.to === a && SET.includes(r.from) && ok(r)))) return;
    }
    // 2. keep one guard dog of each kind
    if (strategy.dogs) {
        for (const dog of ['Foxhound', 'Wolfhound']) {
            if (herd[dog] === 0 && go(RATES.find((r) => r.to === dog && ok(r)))) return;
        }
    }
    // 3. move surplus one step up, towards a missing animal above it
    for (let i = SET.length - 2; i >= 0; i--) {
        if (!SET.slice(i + 1).some((a) => herd[a] === 0)) continue;
        if (go(RATES.find((r) => r.from === SET[i] && r.to === SET[i + 1] && ok(r)))) return;
    }
}

/** Accept any offer that costs only spares (offers are always at bank value); reject the rest. */
function answerOffers(g, stats, winners) {
    const me = g.getCurrentPlayer();
    const offers = g.exchangeManager.getPendingRequests(g.turnNumber, TRADE_EXPIRY)
        .filter((o) => o.targetIndex === me.index);
    for (const o of offers) {
        const sender = g.players[o.requestorIndex];
        const good = surplus(me.herd, o.want.animal) >= o.want.amount
            && sender.herd[o.offer.animal] >= o.offer.amount;
        if (good && g.acceptTrade({requestId: o.id}).ok) {
            stats.trades++;
            for (const p of [sender, me]) if (checkVictoryCondition(p)) winners.push(p.index);
            if (winners.length) return;
        } else {
            // Same effect as GameController.rejectTrade.
            g.exchangeManager.exchangeRequests = g.exchangeManager.exchangeRequests.filter((r) => r.id !== o.id);
        }
    }
}

/** Ask another player's spare for a missing animal, paying spares of equal bank value. One open offer each. */
function makeOffer(g) {
    const me = g.getCurrentPlayer();
    if (g.exchangeManager.exchangeRequests.some((r) => r.requestorIndex === me.index)) return;
    for (const want of [...SET].reverse()) {
        if (me.herd[want] !== 0) continue;
        for (let step = 1; step < g.players.length; step++) {
            const other = g.players[(me.index + step) % g.players.length];
            for (const give of SET) {
                if (give === want) continue;
                const giveAmount = Math.max(1, VALUE[want] / VALUE[give]);
                const wantAmount = Math.max(1, VALUE[give] / VALUE[want]);
                if (surplus(me.herd, give) < giveAmount || surplus(other.herd, want) < wantAmount) continue;
                g.postTradeRequest({
                    targetIndex: other.index,
                    offer: {animal: give, amount: giveAmount},
                    want: {animal: want, amount: wantAmount},
                });
                return;
            }
        }
    }
}

const zero = (keys) => Object.fromEntries(keys.map((k) => [k, 0]));

function play(level, players, strategy, seed) {
    const random = rng(seed);
    const green = faces(DICE_CONFIG[level].greenDice);
    const red = faces(DICE_CONFIG[level].redDice);
    const g = new Logic(Array.from({length: players}, (_, i) => new PlayerState(`P${i + 1}`, i)),
        {tradeExpiry: TRADE_EXPIRY});
    const stats = {
        turns: 0, noGrowth: 0, noGrowthPredator: 0, longestDry: 0, trades: 0, forfeited: 0,
        emptied: zero(ANIMALS), lost: zero(SET), attacks: 0, blocked: 0,
        dogsBought: zero(['Foxhound', 'Wolfhound']), dogsUsed: zero(['Foxhound', 'Wolfhound']),
    };
    const dry = Array(players).fill(0);
    const winners = [];
    const noteStock = () => {
        for (const a of ANIMALS) if (g.bankHerd.herd[a] === 0) stats.emptied[a] = 1;
    };

    while (!winners.length && stats.turns < ROUND_LIMIT * players) {
        const p = g.getCurrentPlayer();
        const herd = p.herd;
        const a = green[Math.floor(random() * green.length)];
        const b = red[Math.floor(random() * red.length)];
        const predator = [a, b].some((f) => f === 'Fox' || f === 'Wolf');
        const before = {...herd};
        const bankBefore = {...g.bankHerd.herd};
        stats.turns++;
        g.processDiceRoll(p, a, b);

        let gained = 0;
        if (predator) {
            for (const [face, dog] of [[a, 'Foxhound'], [b, 'Wolfhound']]) {
                if (face !== 'Fox' && face !== 'Wolf') continue;
                stats.attacks++;
                if (before[dog] > 0) stats.blocked++;
            }
            for (const animal of SET) stats.lost[animal] += before[animal] - herd[animal];
            for (const dog of ['Foxhound', 'Wolfhound']) stats.dogsUsed[dog] += before[dog] - herd[dog];
            stats.noGrowthPredator++;
        } else {
            for (const animal of a === b ? [a] : [a, b]) {
                const due = a === b ? breedingGain(before[animal], 2)
                    : before[animal] > 0 ? breedingGain(before[animal], 1) : 0;
                gained += herd[animal] - before[animal];
                stats.forfeited += Math.max(0, due - Math.min(due, bankBefore[animal]));
            }
        }
        if (gained === 0) stats.noGrowth++;
        dry[p.index] = gained === 0 ? dry[p.index] + 1 : 0;
        stats.longestDry = Math.max(stats.longestDry, dry[p.index]);
        noteStock();

        // D23: check after each completed action.
        if (checkVictoryCondition(p)) winners.push(p.index);
        if (!winners.length && strategy.trade) answerOffers(g, stats, winners);
        if (!winners.length) {
            exchange(g, strategy, stats);
            noteStock();
            if (checkVictoryCondition(p)) winners.push(p.index);
        }
        if (!winners.length) {
            if (strategy.trade) makeOffer(g);
            g.endTurn();
        }
    }

    // Animals are conserved: bank + herds + used dogs must equal the starting stock.
    for (const animal of ANIMALS) {
        const total = g.bankHerd.herd[animal] + g.players.reduce((n, pl) => n + pl.herd[animal], 0)
            + (stats.dogsUsed[animal] ?? 0);
        if (total !== BANK_MAX[animal]) throw new Error(`${animal} not conserved (seed ${seed}): ${total}`);
    }
    return {...stats, winners, rounds: winners.length ? Math.ceil(stats.turns / players) : Infinity};
}

function summarise(level, players, strategy) {
    const games = [];
    // Game i has the same dice seed in every configuration, so comparisons share their luck.
    for (let i = 0; i < GAMES; i++) games.push(play(level, players, strategy, SEED + i * 7919));
    const rounds = games.map((x) => x.rounds).sort((x, y) => x - y);
    const quantile = (q) => rounds[Math.ceil(q * GAMES) - 1];
    const sum = (f) => games.reduce((n, x) => n + f(x), 0);
    const share = (f) => sum((x) => (f(x) ? 1 : 0)) / GAMES;
    const turns = sum((x) => x.turns);
    const dryRuns = games.map((x) => x.longestDry).sort((x, y) => x - y);
    return {
        level, players, strategy: strategy.name,
        p10: quantile(0.1), p50: quantile(0.5), p90: quantile(0.9), p95: quantile(0.95),
        unfinished: share((x) => !x.winners.length),
        seats: Array.from({length: players}, (_, s) => share((x) => x.winners.length === 1 && x.winners[0] === s)),
        joint: sum((x) => (x.winners.length > 1 ? 1 : 0)),
        shorter: share((x) => x.rounds < TARGET[players][0]),
        within: share((x) => x.rounds >= TARGET[players][0] && x.rounds <= TARGET[players][1]),
        longer: share((x) => x.rounds > TARGET[players][1]),
        noGrowth: sum((x) => x.noGrowth) / turns,
        noGrowthPredator: sum((x) => x.noGrowthPredator) / turns,
        dryMedian: dryRuns[Math.floor(GAMES / 2)],
        dryP90: dryRuns[Math.ceil(0.9 * GAMES) - 1],
        emptied: Object.fromEntries(ANIMALS.map((a) => [a, share((x) => x.emptied[a])])),
        forfeited: sum((x) => x.forfeited) / GAMES,
        bought: Object.fromEntries(['Foxhound', 'Wolfhound'].map((d) => [d, sum((x) => x.dogsBought[d]) / GAMES])),
        used: Object.fromEntries(['Foxhound', 'Wolfhound'].map((d) => [d, sum((x) => x.dogsUsed[d]) / GAMES])),
        allUsed: Object.fromEntries(['Foxhound', 'Wolfhound'].map((d) => [d, share((x) => x.dogsUsed[d] === BANK_MAX[d])])),
        attacks: sum((x) => x.attacks) / GAMES,
        blocked: sum((x) => x.blocked) / Math.max(1, sum((x) => x.attacks)),
        lost: Object.fromEntries(SET.map((a) => [a, sum((x) => x.lost[a]) / GAMES])),
        trades: sum((x) => x.trades) / GAMES,
    };
}

const results = [];
for (const level of ['EASY', 'MEDIUM']) {
    for (const players of [2, 3, 4]) {
        for (const strategy of STRATEGIES) {
            results.push(summarise(level, players, strategy));
            process.stderr.write('.');
        }
    }
}
process.stderr.write('\n');

const pc = (x) => `${(100 * x).toFixed(1)}%`;
const n1 = (x) => x.toFixed(1);
const len = (x) => (Number.isFinite(x) ? String(x) : `>${ROUND_LIMIT}`);
const table = (title, head, row) => [
    `## ${title}`, '',
    `| Level | Players | Strategy | ${head.join(' | ')} |`,
    `|${'---|'.repeat(head.length + 3)}`,
    ...results.map((r) => `| ${r.level === 'EASY' ? 'Easy' : 'Medium'} | ${r.players} | ${r.strategy} | ${row(r).join(' | ')} |`),
    '',
];

const report = [
    '# TASK004 simulation results',
    '',
    `Generated by \`scripts/simulation/simulate.mjs --games ${GAMES} --seed ${SEED}\`. ${GAMES} games per row,`,
    `limit ${ROUND_LIMIT} rounds. Strategy, assumptions and limitations: \`task004-simulation.md\`.`,
    '',
    ...table('Game length in rounds', ['P10', 'P50', 'P90', 'P95', 'Unfinished'],
        (r) => [len(r.p10), len(r.p50), len(r.p90), len(r.p95), pc(r.unfinished)]),
    ...table('Against the D8 targets (2 players 25-40 rounds, 3 players 20-35, 4 players 20-30)',
        ['Shorter', 'Within', 'Longer'], (r) => [pc(r.shorter), pc(r.within), pc(r.longer)]),
    ...table('Turns without herd growth', ['All turns', 'of which predator', 'of which no match', 'Longest dry run, median', 'P90'],
        (r) => [pc(r.noGrowth), pc(r.noGrowthPredator), pc(r.noGrowth - r.noGrowthPredator), r.dryMedian, r.dryP90]),
    ...table('Games in which the bank ran out, by animal', [...ANIMALS, 'Gains forfeited per game'],
        (r) => [...ANIMALS.map((a) => pc(r.emptied[a])), n1(r.forfeited)]),
    ...table('Guard dogs, per game', ['Foxhounds bought', 'used', 'all 4 used', 'Wolfhounds bought', 'used', 'all 2 used'],
        (r) => [n1(r.bought.Foxhound), n1(r.used.Foxhound), pc(r.allUsed.Foxhound),
            n1(r.bought.Wolfhound), n1(r.used.Wolfhound), pc(r.allUsed.Wolfhound)]),
    ...table('Predator losses, per game', ['Attacks', 'Blocked', ...SET],
        (r) => [n1(r.attacks), pc(r.blocked), ...SET.map((a) => n1(r.lost[a]))]),
    ...table('Winner by starting position', ['Seat 1', 'Seat 2', 'Seat 3', 'Seat 4', 'Joint wins (games)', 'Unfinished', 'Trades per game'],
        (r) => [...[0, 1, 2, 3].map((s) => (s < r.players ? pc(r.seats[s]) : '-')), r.joint, pc(r.unfinished), n1(r.trades)]),
].join('\n');

if (OUT) fs.writeFileSync(OUT, report);
else process.stdout.write(report);
