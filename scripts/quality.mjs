// Local quality gate. Usage: node scripts/quality.mjs <fast|build|full> [--dist <folder>]
// Writes a report under .quality/reports/ that names the commit it tested. Exit code 0 = passed.
import {spawnSync} from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const mode = process.argv[2];
if (!['fast', 'build', 'full'].includes(mode)) {
    console.error('Usage: node scripts/quality.mjs <fast|build|full> [--dist <folder>]');
    process.exit(2);
}
const distArg = process.argv.indexOf('--dist');
const existingDist = distArg > 0 ? process.argv[distArg + 1] : null;
const dist = existingDist ?? '.quality/dist';

const git = (...args) => spawnSync('git', args, {encoding: 'utf8', maxBuffer: 64 << 20}).stdout ?? '';
/** Identifies exactly what was tested: the commit, plus a fingerprint of anything not committed. */
function revision() {
    const commit = git('rev-parse', 'HEAD').trim();
    const changed = git('status', '--porcelain', '--untracked-files=all').split('\n').filter(Boolean);
    const hash = crypto.createHash('sha256').update(git('diff', 'HEAD', '--binary'));
    for (const file of git('ls-files', '--others', '--exclude-standard').split('\n').filter(Boolean)) {
        hash.update(file).update(fs.readFileSync(file));
    }
    return {commit, clean: changed.length === 0, changed, fingerprint: changed.length ? hash.digest('hex').slice(0, 12) : null};
}

const start = revision();
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const reportDir = `.quality/reports/${stamp}_${start.commit.slice(0, 7)}${start.clean ? '' : '-dirty'}_${mode}`;
fs.mkdirSync(reportDir, {recursive: true});

const stages = [];
function run(name, args, env = {}) {
    process.stdout.write(`${name} ... `);
    const t0 = Date.now();
    const r = spawnSync(process.execPath, args, {
        encoding: 'utf8',
        maxBuffer: 64 << 20,
        env: {...process.env, FORCE_COLOR: '0', QUALITY_REPORT_DIR: reportDir, QUALITY_DIST: dist, ...env},
    });
    const passed = r.status === 0;
    const seconds = Math.round((Date.now() - t0) / 100) / 10;
    fs.writeFileSync(`${reportDir}/${name}.log`, `${r.stdout ?? ''}${r.stderr ?? ''}${r.error ?? ''}`);
    stages.push({name, passed, seconds});
    console.log(`${passed ? 'PASS' : 'FAIL'} (${seconds}s)`);
    return passed;
}

const vite = 'node_modules/vite/bin/vite.js';
const playwright = 'node_modules/@playwright/test/cli.js';

run('metadata', ['scripts/check-metadata.mjs']);
run('lint', ['scripts/lint.mjs']);
run('unit', ['node_modules/vitest/vitest.mjs', 'run', '--reporter=default', '--reporter=junit', `--outputFile.junit=${reportDir}/unit.xml`]);

let bundle = null;
if (mode !== 'fast') {
    let built = true;
    if (!existingDist) {
        // vite is called directly: `npm run build` bumps the version and would modify the tree under test.
        const info = JSON.parse(fs.readFileSync('src/game/config/buildInfo.json', 'utf8'));
        built = run('build', [vite, 'build', '--outDir', dist, '--emptyOutDir'], {VITE_APP_VERSION: info.version});
    }
    const entry = path.join(dist, 'assets/index.js');
    if (built && fs.existsSync(entry)) {
        const bytes = fs.readFileSync(entry);
        bundle = {folder: dist, builtByThisRun: !existingDist, bytes: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex')};
        run('production-smoke', [playwright, 'test', '-c', 'playwright.production.config.js']);
    } else {
        stages.push({name: 'production-smoke', passed: false, seconds: 0});
        console.log(`production-smoke ... FAIL (no bundle at ${entry})`);
    }
}
if (mode === 'full') run('e2e', [playwright, 'test']);

const end = revision();
const unchanged = end.commit === start.commit && end.fingerprint === start.fingerprint;
const passed = unchanged && stages.every((s) => s.passed);
const summary = {
    result: passed ? 'PASS' : 'FAIL',
    mode,
    ...start,
    treeUnchangedDuringRun: unchanged,
    releaseEvidence: passed && start.clean && mode === 'full' && !process.env.QUALITY_NO_GPU,
    node: process.version,
    platform: `${process.platform} ${process.arch}`,
    noGpuMode: Boolean(process.env.QUALITY_NO_GPU),
    finished: new Date().toISOString(),
    bundle,
    stages,
};
fs.writeFileSync(`${reportDir}/summary.json`, JSON.stringify(summary, null, 2) + '\n');
fs.writeFileSync(`${reportDir}/summary.md`, [
    `# Quality report: ${summary.result} (${mode})`,
    '',
    `- Commit: ${start.commit}${start.clean ? '' : ` plus uncommitted changes (fingerprint ${start.fingerprint})`}`,
    `- Tree unchanged during run: ${unchanged}`,
    `- Usable as release evidence: ${summary.releaseEvidence}`,
    `- Node ${summary.node}, ${summary.platform}, no-GPU mode: ${summary.noGpuMode}`,
    ...(bundle ? [`- Bundle: ${bundle.folder} (${bundle.builtByThisRun ? 'built by this run' : 'supplied'}), sha256 ${bundle.sha256}`] : []),
    '',
    '| Stage | Result | Seconds |',
    '|---|---|---|',
    ...stages.map((s) => `| ${s.name} | ${s.passed ? 'PASS' : 'FAIL'} | ${s.seconds} |`),
    ...(start.clean ? [] : ['', '## Uncommitted files', '', ...start.changed.map((c) => `    ${c}`)]),
    '',
].join('\n'));

console.log(`\n${summary.result}  report: ${reportDir}/summary.md`);
process.exit(passed ? 0 : 1);
