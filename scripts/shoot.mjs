import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const output = resolve(root, 'out-c');
const shots = resolve(root, 'screenshots');
rmSync(output, { recursive: true, force: true });
execFileSync(process.execPath, ['main.ts', '--input', '../kit/token-radar-01-kit/input/snapshot.json'], {
  cwd: root, env: { ...process.env, MAKEFUN_OUTPUT_DIR: './out-c' }, stdio: 'inherit'
});
const rows = JSON.parse(readFileSync(resolve(output, 'board.json'), 'utf8')).rows;
const rankOne = rows.find(row => row.rank === 1);
if (!rankOne) throw new Error('Board has no rank 1 row');
const counts = new Map();
for (const row of rows) if (row.category) counts.set(row.category, (counts.get(row.category) ?? 0) + 1);
const category = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];
if (!category) throw new Error('Board has no category to filter');
mkdirSync(shots, { recursive: true });
const page = pathToFileURL(resolve(output, 'dashboard/index.html')).href;
const profile = mkdtempSync(join(tmpdir(), 'token-radar-chromium-'));
try {
for (const [name, hash] of [
  ['1-board.png', ''],
  ['2-detail.png', `#detail=${encodeURIComponent(rankOne.slug)}`],
  ['3-filtered.png', `#cat=${encodeURIComponent(category)}`]
]) {
  execFileSync('/usr/bin/chromium', [
    '--headless', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', `--user-data-dir=${profile}`, 
    '--window-size=1440,900', '--force-device-scale-factor=1', '--virtual-time-budget=5000',
    `--screenshot=${resolve(shots, name)}`, page + hash
  ], { cwd: root, stdio: 'inherit' });
}
} finally { rmSync(profile, { recursive: true, force: true }); }
console.log(`Captured rank 1: ${rankOne.slug}; category: ${category} (${counts.get(category)} rows)`);
