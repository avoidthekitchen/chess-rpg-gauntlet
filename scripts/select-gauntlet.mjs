// The Gauntlet has its own pool. Never give away a journey example or review.
// Run with --write to select from the local Lichess download, or --verify-shipped
// to compare the committed pack with that download without changing any files.
import { createReadStream, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { createZstdDecompress } from 'node:zlib';
import { Chess } from 'chess.js';

const output = 'src/game/gauntletPuzzles.json';
const read = path => JSON.parse(readFileSync(path, 'utf8'));
const verify = process.argv.includes('--verify-shipped');
if (!verify && !process.argv.includes('--write')) throw new Error('Choose --write or --verify-shipped');
const shipped = verify ? new Map(read(output).map(p => [p.id, p])) : null;
const retired = read('data/retired-puzzle-ids.json');
const reserved = new Set([...retired.bountyIds, ...retired.lessonIds]);
// Offline Stockfish.js 19 Lite checks at depths 15, 18 and 21 identified
// ambiguous wins or uncertain payoffs. See docs/gauntlet.md for the criteria.
const skip = new Set([
  '003eP', '005wy', '00798', '00CpR', '00YHj', '00aCb', '00f9v', '00lUJ', '00ouE', '00sTO',
  '00yzf', '0135c', '019cy', '01Dor', '01IFr', '01LIu', '01PjH', '01QK3', '01QsE', '01VBW',
  '01VQD', '01Z8E', '01acW', '01gEg', '02E99', '02FIQ', '02NG2', '02TJh', '02YZG', '02bhz',
  '02czb', '02pbx', '02tYt', '03AhR', '03Ws6', '03cqT', '03jS0', '03owL', '03r91', '03vhP',
  '03wfZ', '046AR', '048EW', '04Hrx', '04h62', '04jQV', '05MNU', '05cdn', '05qO6', '06Ipb',
  '06OET', '06e87', '06l4B', '07B4i', '08SXD', '08qS1', '0ADGw', '0BGvj', '0BSZ7', '0CKIB',
  '0DX6i', '0ESpo', '0EuPK', '0FAff', '0GqjX', '0M2KW', '0OELt', '0dxeR', '0pmdS', '0suZN',
  '0vZgQ', '13ToN', '1Jile', '1OXXk', '1oMRl', 'Bjrlp',
]);
const seen = new Set();
const position = chess => chess.fen().split(' ').slice(0, 2).join(' ');
for (const file of ['src/game/curriculumPuzzles.json', ...readdirSync('src/game/course')
  .filter(f => f.endsWith('Puzzles.json')).map(f => 'src/game/course/' + f)]) {
  for (const p of Object.values(read(file)).flat()) {
    reserved.add(p.id);
    const chess = new Chess(p.fen);
    chess.move(p.moves[0]);
    seen.add(position(chess));
  }
}

// For each colour in each 50-point slice: mates in 1, 2, 3 and material wins.
// More variety where most runs start and where the endless band loops.
function quotas(rating) {
  if (rating < 500) return [13, 7, 0, 0];
  if (rating < 650) return [7, 5, 0, 8];
  if (rating < 1000) return [4, 6, 2, 8];
  if (rating < 1400) return [1, 3, 1, 5];
  if (rating < 2200) return [0, 2, 2, 6];
  return [0, 2, 3, 15];
}

// Prefer short lines with a visible payoff. Never shorten a source line ourselves.
const value = { p: 1, n: 3, b: 3, r: 5, q: 9 };
function suitable(p, mate) {
  const chess = new Chess(p.fen);
  chess.move(p.moves[0]);
  const key = position(chess);
  if (seen.has(key)) return false;
  let gain = 0;
  for (let i = 1; i < p.moves.length; i++) {
    if (i % 2 && chess.moves().length < 2) return false;
    const move = chess.move(p.moves[i]);
    const delta = (value[move.captured] ?? 0) + (move.promotion ? value[move.promotion] - 1 : 0);
    gain += i % 2 ? delta : -delta;
    if (!mate && i === p.moves.length - 1 && !delta) return false;
  }
  if (chess.isDraw() || chess.isCheckmate() !== mate || (!mate && gain < 2)) return false;
  seen.add(key);
  return true;
}

const remaining = new Map();
for (let r = 400; r < 2500; r += 50) for (const color of ['w', 'b']) remaining.set(r + color, quotas(r));
const selected = [];
const input = createInterface({ input: createReadStream('data/raw/lichess_db_puzzle.csv.zst').pipe(createZstdDecompress()), crlfDelay: Infinity });
for await (const row of input) {
  if (verify && !shipped.has(row.slice(0, 5))) continue;
  const [id, fen, line, rating, rd, popularity, plays, tags] = row.split(',');
  if (verify) {
    const p = shipped.get(id);
    if (!p || reserved.has(id) || p.fen !== fen || p.moves.join(' ') !== line || p.themes.join(' ') !== tags ||
      p.rating !== +rating || p.quality.rd !== +rd || p.quality.popularity !== +popularity || p.quality.plays !== +plays)
      throw new Error(`Source mismatch: ${id}`);
    shipped.delete(id);
    continue;
  }
  if (!(+rating >= 400 && +rating < 2500 && +rd <= 90 && +popularity >= 85 && +plays >= 300) || reserved.has(id) || skip.has(id)) continue;
  const [board, color] = fen.split(' ');
  const quota = remaining.get(Math.floor(+rating / 50) * 50 + color);
  if (!quota || !tags || line.length > 35) continue;
  const moves = line.split(' ');
  const themes = tags.split(' ');
  const mate = themes.includes('mate');
  const kind = mate ? moves.length / 2 - 1 : 3;
  if (!quota[kind] || ![2, 4, 6].includes(moves.length) || (!mate && !themes.includes('crushing'))) continue;
  if (board.replace(/[^a-z]/gi, '').length > (+rating < 650 ? 14 : +rating < 1100 ? 20 : 30)) continue;
  const p = { id, fen, moves, rating: +rating, themes, quality: { rd: +rd, popularity: +popularity, plays: +plays } };
  if (!suitable(p, mate)) continue;
  selected.push(p);
  quota[kind]--;
}
if (verify) {
  if (shipped.size) throw new Error(`Missing sources: ${[...shipped.keys()]}`);
  console.log(`Verified ${read(output).length} unchanged Gauntlet puzzles against the local Lichess database.`);
} else {
  for (const [bin, missing] of remaining) if (missing.some(Boolean)) throw new Error(`Short of ${missing} boards in ${bin}`);
  selected.sort((a, b) => a.rating - b.rating);
  writeFileSync(output, '[\n' + selected.map(p => '  ' + JSON.stringify(p)).join(',\n') + '\n]\n');
  console.log(`Selected ${selected.length} Gauntlet puzzles.`);
}
