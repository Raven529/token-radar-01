import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, isBoardEligible, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

function option(name: string, fallback: string): string {
  const flag = `--${name}`;
  const index = process.argv.indexOf(flag);
  if (index !== -1) {
    if (!process.argv[index + 1] || process.argv[index + 1].startsWith('--')) throw new Error(`${flag} needs a value`);
    return process.argv[index + 1];
  }
  return process.argv.find(a => a.startsWith(`${flag}=`))?.slice(flag.length + 1) ?? fallback;
}
const root = fileURLToPath(new URL('.', import.meta.url));
const input = option('input', '/input');
const inputFile = input.endsWith('.json') ? input : join(input, 'snapshot.json');
const out = resolve(option('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output'));
const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
const { board, radar } = buildRadar(snapshot);
const issue = boardIssue(board, snapshot);
if (issue) throw new Error(issue);
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
writeFileSync(join(out, 'data.js'), dataScript(radar));
for (const dir of ['dashboard', 'screenshots']) {
  const destination = join(out, dir);
  rmSync(destination, { recursive: true, force: true });
  const source = join(root, dir);
  if (existsSync(source)) cpSync(source, destination, { recursive: true, filter: path => !path.split('/').at(-1)!.startsWith('.') });
}
const dashboard = join(out, 'dashboard');
const screenshots = join(out, 'screenshots');
const ready = existsSync(join(dashboard, 'index.html')) && existsSync(screenshots) && readdirSync(screenshots).length >= 3;
const dossier = join(out, 'dossier.json');
if (ready) writeFileSync(dossier, buildDossier(out, { text_max_bytes: 65536, screenshots: { max: 4, max_bytes: 524288 }, dashboard: { max_files: 400, max_bytes: 4194304 } }));
else rmSync(dossier, { force: true });
const covered = board.filter(row => row.watchlist).length;
console.log(`token radar: ${snapshot.protocols.filter(isBoardEligible).length} eligible protocols; ${board.length} board rows; watchlist ${covered}/${snapshot.watchlist.length}; ${board.length - covered} rows beyond watchlist`);
console.log(ready ? `Wrote board, data, dashboard, screenshots and dossier to ${out}` : `Wrote board and data to ${out}; dossier awaits dashboard and screenshots`);
