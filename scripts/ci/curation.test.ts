import { expect, it } from 'vitest';
import type { PublishedPuzzle } from '../../src/game/puzzle';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { zstdCompressSync } from 'node:zlib';

const repo = fileURLToPath(new URL('../../', import.meta.url));
const gauntlet = 'src/game/gauntletPuzzles.json';
const sourceRow = (p: PublishedPuzzle) => [p.id, p.fen, p.moves.join(' '), String(p.rating), String(p.quality.rd),
  String(p.quality.popularity), String(p.quality.plays), p.themes.join(' ')];
function fixture(run: (root: string, rows: string[][]) => void) {
  const root = mkdtempSync(join(tmpdir(), 'pawnshire-curation-'));
  try {
    for (const dir of ['scripts', 'src/game/course', 'data/raw']) mkdirSync(join(root, dir), { recursive: true });
    symlinkSync(join(repo, 'node_modules'), join(root, 'node_modules'), 'dir');
    for (const name of ['select-curriculum.mjs', 'select-gauntlet.mjs', 'puzzle-candidates.mjs']) copyFileSync(join(repo, 'scripts', name), join(root, 'scripts', name));
    copyFileSync(join(repo, 'data/retired-puzzle-ids.json'), join(root, 'data/retired-puzzle-ids.json'));
    copyFileSync(join(repo, gauntlet), join(root, gauntlet));
    const files = ['src/game/curriculumPuzzles.json', ...readdirSync(join(repo, 'src/game/course')).filter(name => name.endsWith('Puzzles.json')).map(name => `src/game/course/${name}`)];
    const rows: string[][] = [];
    for (const file of files) {
      copyFileSync(join(repo, file), join(root, file));
      const pack = JSON.parse(readFileSync(join(repo, file), 'utf8'));
      rows.push(...(Object.values(pack).flat() as PublishedPuzzle[]).map(sourceRow));
    }
    run(root, rows);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
function database(root: string, rows: string[][]) {
  writeFileSync(join(root, 'data/raw/lichess_db_puzzle.csv.zst'), zstdCompressSync(Buffer.from(rows.map(row => row.join(',')).join('\n'))));
}
function select(root: string, ...args: string[]) {
  return spawnSync(process.execPath, ['scripts/select-curriculum.mjs', ...args], { cwd: root, encoding: 'utf8' });
}
it('verifies every shipped source without retired runtime packs', () => fixture((root, rows) => {
  database(root, rows);
  const result = select(root, '--verify-shipped');
  expect(result.status, result.stderr).toBe(0);
  expect(result.stdout).toContain(`Verified ${new Set(rows.map(row => row[0])).size} unchanged published puzzles`);
  rows[0][3] = String(Number(rows[0][3]) + 1);
  database(root, rows);
  const mismatch = select(root, '--verify-shipped');
  expect(mismatch.status).toBe(1);
  expect(mismatch.stderr).toContain(`Source mismatch: ${rows[0][0]}`);
}));
it('keeps theme shortlisting runnable after retiring the bounty-pack builder', () => fixture((root, rows) => {
  const fresh = rows.find(row => row[7].split(' ').includes('doubleCheck'))!.slice();
  fresh[0] = 'zzFresh';
  const reserved = JSON.parse(readFileSync(join(root, gauntlet), 'utf8'))[0];
  database(root, [...rows, [reserved.id, ...fresh.slice(1)], fresh]);
  const result = select(root, '--candidates', 'doubleCheck', '--min', '400', '--max', '1300');
  expect(result.status, result.stderr).toBe(0);
  const shortlist = JSON.parse(readFileSync(join(root, 'data/raw/candidates-doubleCheck.json'), 'utf8'));
  expect(shortlist.tag).toBe('doubleCheck');
  // Published puzzles are never offered again; only the unpublished copy remains.
  expect(shortlist.candidates.map((p: { id: string }) => p.id)).toEqual(['zzFresh']);
}));

it('preserves the Gauntlet lines and catches missing sources and changed replies', () => fixture((root, rows) => {
  const shipped: PublishedPuzzle[] = JSON.parse(readFileSync(join(root, gauntlet), 'utf8'));
  const pool = shipped.map(sourceRow);
  const run = (arg: string) => spawnSync(process.execPath, ['scripts/select-gauntlet.mjs', arg], { cwd: root, encoding: 'utf8' });
  database(root, [...rows, ...pool]);
  const selected = run('--write');
  expect(selected.status, selected.stderr).toBe(0);
  expect(JSON.parse(readFileSync(join(root, gauntlet), 'utf8'))).toEqual(shipped);
  const verified = run('--verify-shipped');
  expect(verified.status, verified.stderr).toBe(0);
  expect(verified.stdout).toContain(`Verified ${shipped.length} unchanged Gauntlet puzzles`);
  database(root, pool.slice(1));
  expect(run('--verify-shipped').stderr).toContain(`Missing sources: ${pool[0][0]}`);
  const changed = pool.find(row => row[2].split(' ').length >= 4)!;
  changed[2] = changed[2].split(' ').slice(0, 2).join(' ');
  database(root, pool);
  expect(run('--verify-shipped').stderr).toContain(`Source mismatch: ${changed[0]}`);
}), 15000);
