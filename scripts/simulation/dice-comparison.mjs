// Exploratory comparison of dice, guard dog and bank exchange variants for TASK004 (decision D4).
// NOT part of the game or the quality gate. The variants are experiments, not approved changes.
// Usage: node scripts/simulation/dice-comparison.mjs [--games 20000] [--seed 12345]
//          [--workers N] [--out report.md] [--json data.json]
// See docs/task004-simulation.md. Rules are applied here; no production file is modified.
import fs from 'node:fs';
import os from 'node:os';
import {isMainThread, parentPort, Worker, workerData} from 'node:worker_threads';
import {breedingGain, checkVictoryCondition, exchangeWithBankAtomic, Logic} from '../../src/game/core/Logic.js';
import {PlayerState} from '../../src/game/core/PlayerState.js';
import {BANK_MAX} from '../../src/game/constants/BankConfig.js';
import {DICE_CONFIG} from '../../src/game/constants/DiceConfig.js';
import {EXCHANGE_RATES} from '../../src/game/constants/ExchangeRates.js';
import {WIN_REQUIREMENTS as SET} from '../../src/game/constants/Constants.js';

const ROUND_LIMIT = 1000;
const TRADE_EXPIRY = 5;
const TARGET = {2: [25, 40], 3: [20, 35], 4: [20, 30]}; // decision D8, rounds (provisional)
const ANIMALS = Object.keys(BANK_MAX);
const DOGS = ['Foxhound', 'Wolfhound'];
const VALUE = {Rabbit: 1, Sheep: 6, Pig: 12, Cow: 36, Horse: 72};
const RATES = Object.entries(EXCHANGE_RATES).map(([key, r]) => {
    const [from, to] = key.split('->');
    return {from, to, ...r};
});

// ---- dice ---------------------------------------------------------------------------------------
const faces = (die) => Object.entries(die).flatMap(([face, n]) => Array(n).fill(face));
const easyGreen = faces(DICE_CONFIG.EASY.greenDice);
const easyRed = faces(DICE_CONFIG.EASY.redDice);
// Every variant differs from Easy in exactly one face position (the last Rabbit), so one random
// draw gives the same face in all configurations except where the variant itself differs.
const LAST_RABBIT = easyGreen.lastIndexOf('Rabbit');
const swap = (die, face) => die.map((f, i) => (i === LAST_RABBIT ? face : f));
const DICE = {
    'Easy': [easyGreen, easyRed],
    'Normal A (+Fox)': [swap(easyGreen, 'Fox'), easyRed],
    'Normal B (+Wolf)': [easyGreen, swap(easyRed, 'Wolf')],
    'Hard': [swap(easyGreen, 'Fox'), swap(easyRed, 'Wolf')],
};
// Hard must be exactly the game's Medium dice.
for (const [die, config] of [[0, DICE_CONFIG.MEDIUM.greenDice], [1, DICE_CONFIG.MEDIUM.redDice]]) {
    const sorted = (a) => [...a].sort().join();
    if (sorted(DICE.Hard[die]) !== sorted(faces(config))) throw new Error('Hard dice differ from Medium');
}

// ---- strategies and scenarios -------------------------------------------------------------------
const STRATEGIES = {
    'plain': {dogs: false, trade: false},
    'dogs': {dogs: true, trade: false},
    'trade': {dogs: false, trade: true},
    'dogs+trade': {dogs: true, trade: true},
};
// single: the game's rule, one rate once. needed/max: one transaction of k times one rate, with k
// just enough for the next step, or as large as spare animals and bank stock allow.
const EXCHANGES = ['single', 'needed', 'max'];

function scenarios() {
    const list = [];
    for (const players of [2, 3, 4]) {
        for (const dice of Object.keys(DICE)) {
            for (const exchange of EXCHANGES) {
                for (const [strategy, s] of Object.entries(STRATEGIES)) {
                    // Without buying dogs nobody owns one, so returning them cannot matter.
                    for (const dogRule of s.dogs ? ['removed', 'returned'] : ['removed']) {
                        list.push({players, dice, exchange, strategy, dogRule});
                    }
                }
            }
        }
    }
    return list;
}

// ---- one game -----------------------------------------------------------------------------------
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

const surplus = (herd, animal) => herd[animal] - 1;
const zero = (keys) => Object.fromEntries(keys.map((k) => [k, 0]));
const worth = (herd) => SET.reduce((n, a) => n + herd[a] * VALUE[a], 0);
const species = (herd) => SET.filter((a) => herd[a] > 0).length;

/** How many times to apply a rate in one transaction. */
function multiple(g, rate, mode) {
    if (mode === 'single' || !SET.includes(rate.from) || !SET.includes(rate.to)) return 1;
    const herd = g.getCurrentPlayer().herd;
    const max = Math.min(Math.floor((herd[rate.from] - 1) / rate.give), Math.floor(g.bankHerd.herd[rate.to] / rate.get));
    if (mode === 'max') return Math.max(1, max);
    // needed: enough of `to` to take the next step while keeping one, or one if it is the goal itself.
    const next = RATES.find((r) => r.from === rate.to && r.to === SET[SET.indexOf(rate.to) + 1]);
    const higherMissing = next && SET.slice(SET.indexOf(rate.to) + 1).some((a) => herd[a] === 0);
    const want = higherMissing ? next.give + 1 : 1;
    return Math.max(1, Math.min(max, Math.ceil((want - herd[rate.to]) / rate.get)));
}

/** One bank transaction, never giving away the last of a winning animal. */
function exchange(g, strategy, mode, stats) {
    if (g.turnState.hasExchanged) return;
    const herd = g.getCurrentPlayer().herd;
    const bank = g.bankHerd.herd;
    const ok = (r) => herd[r.from] - r.give >= (SET.includes(r.from) ? 1 : 0) && bank[r.to] >= r.get;
    const go = (r) => {
        if (!r) return false;
        const times = multiple(g, r, mode);
        for (let i = 0; i < times; i++) {
            const done = exchangeWithBankAtomic({player: g.getCurrentPlayer(), bank: g.bankHerd, animalFrom: r.from, animalTo: r.to});
            if (!done.ok) throw new Error(`exchange failed: ${done.reason}`);
        }
        g.turnState.hasExchanged = true;
        if (DOGS.includes(r.to)) stats.bought[r.to] += r.get;
        if (times > 1) stats.multiples++;
        return true;
    };
    // 1. get a missing animal, hardest first
    for (const a of [...SET].reverse()) {
        if (herd[a] === 0 && go(RATES.find((r) => r.to === a && SET.includes(r.from) && ok(r)))) return;
    }
    // 2. keep one guard dog of each kind
    if (strategy.dogs) {
        for (const dog of DOGS) {
            const rate = RATES.find((r) => r.to === dog);
            if (herd[dog] > 0 || herd[rate.from] - rate.give < 1) continue;
            if (bank[dog] === 0) stats.refused[dog]++; // wanted and affordable, but none in the bank
            else if (go(rate)) return;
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
        const good = surplus(me.herd, o.want.animal) >= o.want.amount && sender.herd[o.offer.animal] >= o.offer.amount;
        if (good && g.acceptTrade({requestId: o.id}).ok) {
            stats.trades++;
            for (const p of [sender, me]) if (checkVictoryCondition(p)) winners.push(p.index);
            if (winners.length) return;
        } else {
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
                g.postTradeRequest({targetIndex: other.index, offer: {animal: give, amount: giveAmount}, want: {animal: want, amount: wantAmount}});
                return;
            }
        }
    }
}

function play({players, dice, exchange: mode, strategy: name, dogRule}, seed) {
    const strategy = STRATEGIES[name];
    const random = rng(seed);
    const [green, red] = DICE[dice];
    const g = new Logic(Array.from({length: players}, (_, i) => new PlayerState(`P${i + 1}`, i)), {tradeExpiry: TRADE_EXPIRY});
    const stats = {
        turns: 0, noGrowth: 0, longestDry: 0, trades: 0, multiples: 0, forfeited: 0, attacks: 0, blocked: 0,
        halved: 0, wiped: 0, nearWinLost: 0,
        emptied: zero(ANIMALS), lost: zero(SET), bought: zero(DOGS), used: zero(DOGS), refused: zero(DOGS),
        outOfStock: zero(DOGS),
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
        for (const dog of DOGS) if (g.bankHerd.herd[dog] === 0) stats.outOfStock[dog]++;
        stats.turns++;
        g.processDiceRoll(p, a, b);

        let gained = 0;
        if (predator) {
            if (a === 'Fox') { stats.attacks++; if (before.Foxhound > 0) stats.blocked++; }
            if (b === 'Wolf') { stats.attacks++; if (before.Wolfhound > 0) stats.blocked++; }
            for (const animal of SET) stats.lost[animal] += before[animal] - herd[animal];
            for (const dog of DOGS) {
                const spent = before[dog] - herd[dog];
                stats.used[dog] += spent;
                if (dogRule === 'returned') g.bankHerd.herd[dog] += spent;
            }
            // Severe setbacks (definitions in the documentation).
            if (worth(before) >= 12 && worth(herd) * 2 <= worth(before)) stats.halved++;
            const speciesLost = species(before) - species(herd);
            if (speciesLost >= 3) stats.wiped++;
            if (species(before) >= 4 && speciesLost >= 2) stats.nearWinLost++;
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
            exchange(g, strategy, mode, stats);
            noteStock();
            if (checkVictoryCondition(p)) winners.push(p.index);
        }
        if (!winners.length) {
            if (strategy.trade) makeOffer(g);
            g.endTurn();
        }
    }

    // Conservation: a used dog is outside the game only when dogs are removed.
    for (const animal of ANIMALS) {
        const total = g.bankHerd.herd[animal] + g.players.reduce((n, pl) => n + pl.herd[animal], 0)
            + (dogRule === 'removed' ? stats.used[animal] ?? 0 : 0);
        if (total !== BANK_MAX[animal]) throw new Error(`${animal} not conserved (seed ${seed}): ${total}`);
    }
    return {...stats, winners, rounds: winners.length ? Math.ceil(stats.turns / players) : Infinity};
}

// ---- aggregation --------------------------------------------------------------------------------
function summarise(scenario, count, seed) {
    const games = [];
    for (let i = 0; i < count; i++) games.push(play(scenario, seed + i * 7919));
    const {players, dogRule} = scenario;
    const sorted = (f) => games.map(f).sort((x, y) => x - y);
    const quantile = (list, q) => list[Math.ceil(q * count) - 1];
    const rounds = sorted((x) => x.rounds);
    const dryRuns = sorted((x) => x.longestDry);
    const sum = (f) => games.reduce((n, x) => n + f(x), 0);
    const share = (f) => sum((x) => (f(x) ? 1 : 0)) / count;
    const turns = sum((x) => x.turns);
    const per100 = (f) => (100 * sum(f)) / turns;
    const byDog = (f) => Object.fromEntries(DOGS.map((d) => [d, f(d)]));
    return {
        ...scenario,
        p10: quantile(rounds, 0.1), p50: quantile(rounds, 0.5), p90: quantile(rounds, 0.9), p95: quantile(rounds, 0.95),
        within: share((x) => x.rounds >= TARGET[players][0] && x.rounds <= TARGET[players][1]),
        over: share((x) => x.rounds > TARGET[players][1]),
        unfinished: share((x) => !x.winners.length),
        joint: sum((x) => (x.winners.length > 1 ? 1 : 0)),
        trades: sum((x) => x.trades) / count,
        multiples: sum((x) => x.multiples) / count,
        noGrowth: sum((x) => x.noGrowth) / turns,
        dryMedian: quantile(dryRuns, 0.5), dryP90: quantile(dryRuns, 0.9),
        attacks: per100((x) => x.attacks),
        blocked: sum((x) => x.blocked) / Math.max(1, sum((x) => x.attacks)),
        lost: Object.fromEntries(SET.map((a) => [a, per100((x) => x.lost[a])])),
        halved: per100((x) => x.halved), wiped: per100((x) => x.wiped), nearWinLost: per100((x) => x.nearWinLost),
        gamesWithNearWinLost: share((x) => x.nearWinLost > 0),
        halvedPerPlayerGame: sum((x) => x.halved) / count / players,
        bought: byDog((d) => sum((x) => x.bought[d]) / count),
        used: byDog((d) => sum((x) => x.used[d]) / count),
        refused: byDog((d) => sum((x) => x.refused[d]) / count),
        outOfStock: byDog((d) => sum((x) => x.outOfStock[d]) / turns),
        everOut: byDog((d) => share((x) => x.emptied[d])),
        goneForGood: byDog((d) => (dogRule === 'removed' ? share((x) => x.used[d] === BANK_MAX[d]) : 0)),
        emptied: Object.fromEntries(ANIMALS.map((a) => [a, share((x) => x.emptied[a])])),
        forfeited: sum((x) => x.forfeited) / count,
    };
}

// ---- report -------------------------------------------------------------------------------------
function report(results, count, seed) {
    const pc = (x) => `${(100 * x).toFixed(1)}%`;
    const n1 = (x) => x.toFixed(1);
    const n2 = (x) => x.toFixed(2);
    const len = (x) => (x === null || x === Infinity ? `>${ROUND_LIMIT}` : String(x));
    const table = (title, head, row, keep = () => true) => [
        `## ${title}`, '',
        `| Players | Dice | Exchange | Strategy | Used dogs | ${head.join(' | ')} |`,
        `|${'---|'.repeat(head.length + 5)}`,
        ...results.filter(keep).map((r) => `| ${r.players} | ${r.dice} | ${r.exchange} | ${r.strategy} | ${r.strategy.startsWith('dogs') ? r.dogRule : 'n/a'} | ${row(r).join(' | ')} |`),
        '',
    ];
    const dogsOnly = (r) => r.strategy.startsWith('dogs');
    return [
        '# TASK004 dice, dog and exchange comparison: results', '',
        `Generated by \`scripts/simulation/dice-comparison.mjs --games ${count} --seed ${seed}\`. ${count} games per row,`,
        `limit ${ROUND_LIMIT} rounds. Method, definitions and limitations: \`task004-simulation.md\`.`,
        'The variants are experiments, not approved changes. "n/a": the strategy never buys dogs.', '',
        ...table('Game length in rounds', ['P10', 'P50', 'P90', 'P95', 'Within target', 'Over target', 'Unfinished'],
            (r) => [len(r.p10), len(r.p50), len(r.p90), len(r.p95), pc(r.within), pc(r.over), pc(r.unfinished)]),
        ...table('Turns without herd growth', ['All turns', 'Longest dry run, median', 'P90'],
            (r) => [pc(r.noGrowth), r.dryMedian, r.dryP90]),
        ...table('Predator losses per 100 turns', ['Attacks', 'Blocked', ...SET],
            (r) => [n1(r.attacks), pc(r.blocked), ...SET.map((a) => n1(r.lost[a]))]),
        ...table('Severe setbacks', ['Value halved, per 100 turns', '3+ species lost, per 100 turns', 'Near-win lost, per 100 turns', 'Games with a near-win lost', 'Halvings per player per game'],
            (r) => [n2(r.halved), n2(r.wiped), n2(r.nearWinLost), pc(r.gamesWithNearWinLost), n1(r.halvedPerPlayerGame)]),
        ...table('Guard dogs: purchases and consumption, per game', ['Foxhounds bought', 'used', 'Wolfhounds bought', 'used', 'Foxhound wanted, none available', 'Wolfhound wanted, none available'],
            (r) => [n1(r.bought.Foxhound), n1(r.used.Foxhound), n1(r.bought.Wolfhound), n1(r.used.Wolfhound), n1(r.refused.Foxhound), n1(r.refused.Wolfhound)], dogsOnly),
        ...table('Guard dogs: temporary exhaustion and permanent removal', ['Turns with no Foxhound in bank', 'Turns with no Wolfhound in bank', 'Games ever out: Foxhound', 'Wolfhound', 'All 4 Foxhounds gone for good', 'Both Wolfhounds gone for good'],
            (r) => [pc(r.outOfStock.Foxhound), pc(r.outOfStock.Wolfhound), pc(r.everOut.Foxhound), pc(r.everOut.Wolfhound), pc(r.goneForGood.Foxhound), pc(r.goneForGood.Wolfhound)], dogsOnly),
        ...table('Bank stock exhaustion (games in which the bank held none at some moment)', [...SET, 'Gains forfeited per game'],
            (r) => [...SET.map((a) => pc(r.emptied[a])), n1(r.forfeited)]),
        ...table('Activity', ['Trades per game', 'Transactions with a multiple per game', 'Joint wins (games)'],
            (r) => [n2(r.trades), n1(r.multiples), r.joint]),
    ].join('\n');
}

// ---- main / worker ------------------------------------------------------------------------------
if (isMainThread) {
    const arg = (name, fallback) => {
        const i = process.argv.indexOf(`--${name}`);
        return i > 0 ? process.argv[i + 1] : fallback;
    };
    const count = Number(arg('games', 20000));
    const seed = Number(arg('seed', 12345));
    const workers = Number(arg('workers', Math.max(1, os.cpus().length - 2)));
    const jobs = scenarios();
    const results = Array(jobs.length);
    let next = 0;
    let done = 0;
    await Promise.all(Array.from({length: workers}, () => new Promise((resolve, reject) => {
        const w = new Worker(new URL(import.meta.url), {workerData: {count, seed}});
        const give = () => {
            if (next >= jobs.length) return w.terminate().then(resolve);
            w.postMessage({index: next, scenario: jobs[next]});
            next++;
        };
        w.on('message', ({index, result}) => {
            results[index] = result;
            if (++done % 12 === 0) process.stderr.write(`${done}/${jobs.length} `);
            give();
        });
        w.on('error', reject);
        give();
    })));
    const out = arg('out', null);
    const json = arg('json', null);
    const text = report(results, count, seed);
    if (json) fs.writeFileSync(json, JSON.stringify(results));
    if (out) fs.writeFileSync(out, text);
    else process.stdout.write(text);
} else {
    parentPort.on('message', ({index, scenario}) => {
        parentPort.postMessage({index, result: summarise(scenario, workerData.count, workerData.seed)});
    });
}
