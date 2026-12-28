// Fails when the version, the lockfile or the installed packages disagree with package.json.
import fs from 'node:fs';

const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const pkg = read('package.json');
const lock = read('package-lock.json');
const root = lock.packages[''];
const problems = [];
const same = (what, a, b) => a === b || problems.push(`${what}: ${a} != ${b}`);

same('version, package.json vs package-lock.json', pkg.version, lock.version);
same('version, package.json vs package-lock.json root package', pkg.version, root.version);
same('version, package.json vs buildInfo.json', pkg.version, read('src/game/config/buildInfo.json').semver);

const sorted = (o = {}) => JSON.stringify(Object.entries(o).sort());
for (const field of ['dependencies', 'devDependencies', 'engines']) {
    same(`${field}, package.json vs package-lock.json`, sorted(pkg[field]), sorted(root[field]));
}

for (const name of Object.keys({...pkg.dependencies, ...pkg.devDependencies})) {
    const installed = `node_modules/${name}/package.json`;
    if (!fs.existsSync(installed)) problems.push(`${name} is not installed (run npm ci)`);
    else same(`${name}, installed vs locked (run npm ci)`, read(installed).version, lock.packages[`node_modules/${name}`]?.version);
}

const [major, minor] = process.versions.node.split('.').map(Number);
if (!((major === 20 && minor >= 19) || (major === 22 && minor >= 12) || major > 22)) {
    problems.push(`Node ${process.versions.node} is outside ${pkg.engines.node}`);
}

console.log(problems.length ? problems.join('\n') : 'Metadata, lockfile and installed packages agree.');
process.exit(problems.length ? 1 : 0);
