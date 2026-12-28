// ESLint with a ratchet: violations listed in lint-baseline.json are tolerated, new ones fail.
// `node scripts/lint.mjs --update` rewrites the baseline (review the diff before committing).
import fs from 'node:fs';
import path from 'node:path';
import {ESLint} from 'eslint';

const BASELINE = 'scripts/lint-baseline.json';

const results = await new ESLint({extensions: ['.js', '.mjs', '.cjs']}).lintFiles(['.']);
const found = results.flatMap(r => r.messages.map(m => ({
    file: path.relative(process.cwd(), r.filePath).replaceAll('\\', '/'),
    rule: m.ruleId ?? 'parse-error',
    message: m.message,
    line: m.line,
})));

// Keyed without line numbers, so unrelated edits to a file do not move entries out of the baseline.
const key = v => `${v.file} | ${v.rule} | ${v.message}`;
const counts = {};
for (const v of found) counts[key(v)] = (counts[key(v)] ?? 0) + 1;

if (process.argv.includes('--update')) {
    const sorted = Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)));
    fs.writeFileSync(BASELINE, JSON.stringify(sorted, null, 2) + '\n');
    console.log(`Baseline written: ${found.length} known violations.`);
    process.exit(0);
}

const baseline = JSON.parse(fs.readFileSync(BASELINE, 'utf8'));
const added = Object.keys(counts).filter(k => counts[k] > (baseline[k] ?? 0));
const gone = Object.keys(baseline).filter(k => (counts[k] ?? 0) < baseline[k]);

for (const k of added) {
    const lines = found.filter(v => key(v) === k).map(v => v.line).join(', ');
    console.log(`NEW  ${k} (line ${lines})`);
}
for (const k of gone) console.log(`FIXED, remove from baseline  ${k}`);
console.log(`${found.length} violations, ${added.length} new kinds, ${gone.length} stale baseline entries.`);
// A stale entry fails too: otherwise a fixed violation could silently come back.
process.exit(added.length || gone.length ? 1 : 0);
