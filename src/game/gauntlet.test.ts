import { Chess, type Move } from 'chess.js';
import { describe, expect, it } from 'vitest';
import retired from '../../data/retired-puzzle-ids.json';
import { COURSE_LESSONS } from './curriculum';
import { GAUNTLET_PUZZLES, GauntletDeck, GauntletRun, OPPONENTS, gauntletBand, gauntletCrown, gauntletOutcome, opponentArrival, opponentIndex } from './gauntlet';
import { GAUNTLET_LINES, gauntletCheer } from './gauntletCheers';
import { playPuzzleTurn, puzzleStart, uciMove } from './puzzle';

const position = (fen: string) => fen.split(' ').slice(0, 2).join(' ');
const content = GAUNTLET_PUZZLES;
const seed = () => {
  let state = 1;
  return () => (state = state * 16807 % 2147483647) / 2147483647;
};

describe('Gauntlet sources', () => {
  it('keeps the journey fresh, uses both sides equally and preserves every published turn', () => {
    const journey = COURSE_LESSONS.flatMap(l => [l.show, ...l.waves.flatMap(w => [w.main, w.backup])]);
    const ids = new Set([...retired.bountyIds, ...retired.lessonIds, ...journey.map(p => p.id)]);
    const boards = new Set(journey.map(p => position(puzzleStart(p).fen)));
    let white = 0;
    expect(content).toHaveLength(1200);
    for (const p of content) {
      expect(p.id).toMatch(/^[a-zA-Z0-9]{5}$/);
      expect(ids.has(p.id), p.id).toBe(false);
      ids.add(p.id);
      expect(p.rating).toBeGreaterThanOrEqual(400);
      expect(p.rating).toBeLessThan(2500);
      expect(p.quality.rd).toBeLessThanOrEqual(90);
      expect(p.quality.popularity).toBeGreaterThanOrEqual(85);
      expect(p.quality.plays).toBeGreaterThanOrEqual(300);
      expect([2, 4, 6]).toContain(p.moves.length);
      expect(p.themes.some(t => t === 'mate' || t === 'crushing')).toBe(true);
      const { fen, solver } = puzzleStart(p);
      if (solver === 'w') white++;
      const key = position(fen);
      expect(boards.has(key), p.id).toBe(false);
      boards.add(key);
      const board = new Chess(fen);
      for (let i = 1; i < p.moves.length; i += 2) {
        const legal = board.moves();
        expect(legal.length, p.id).toBeGreaterThan(1);
        // No player should lose a streak for giving checkmate. Check every mate
        // available at every solver decision, including alternative promotions.
        for (const san of legal.filter(m => m.endsWith('#'))) {
          const mate = new Chess(board.fen()).move(san);
          expect(playPuzzleTurn(p, board.fen(), (i - 1) / 2, mate.lan)?.verdict, p.id).toBe('solved');
        }
        const turn = playPuzzleTurn(p, board.fen(), (i - 1) / 2, p.moves[i])!;
        expect(turn.verdict, p.id).toBe(i === p.moves.length - 1 ? 'solved' : 'correct');
        expect(turn.move.after, p.id).toBe(board.move(uciMove(p.moves[i])).after);
        if (i + 1 < p.moves.length) expect(turn.reply?.after, p.id).toBe(board.move(uciMove(p.moves[i + 1])).after);
        else expect(turn.reply).toBeNull();
      }
      expect(board.isCheckmate(), p.id).toBe(p.themes.includes('mate'));
      expect(board.isDraw(), p.id).toBe(false);
    }
    expect(white * 2).toBe(content.length);
  }, 15000);
});

describe('Gauntlet deck', () => {
  it.each([
    [0, 'r1', 400, 649], [5, 'r2', 550, 799], [10, 'r3', 700, 949], [15, 'r4', 850, 1099],
    [20, 'r5', 1000, 1299], [25, 'finale', 1150, 1449], [30, 'finale', 1300, 1599],
    [35, 'finale', 1450, 1749], [40, 'finale', 1600, 1899], [45, 'finale', 1750, 2049], [50, 'finale', 1900, 2199],
    [55, 'finale', 2050, 2349], [60, 'finale', 2200, 2499], [10000, 'finale', 2200, 2499],
  ] as const)('changes opponents or difficulty every five solves, starting at %i', (score, region, min, max) => {
    for (let i = 0; i < 5; i++) expect(gauntletBand(score + i)).toEqual({ region, min, max });
    const pool = content.filter(p => p.rating >= min && p.rating <= max);
    expect(pool.length).toBeGreaterThanOrEqual(120);
    expect(pool.filter(p => p.fen.split(' ')[1] === 'b').length).toBe(pool.length / 2);
  });

  it('opens with one or two solver moves and a new board on immediate restart', () => {
    const random = seed();
    const openings = new Set<string>();
    for (let i = 0; i < 80; i++) {
      const p = new GauntletDeck(random).draw(0);
      expect(p.moves.length).toBeLessThanOrEqual(4);
      openings.add(p.id);
    }
    expect(openings.size).toBeGreaterThan(40);
    const run = new GauntletRun({ best: 0, random: () => 0 });
    const again = new GauntletRun({ best: 0, random: () => 0, avoidOpening: run.opening });
    expect(again.opening).not.toBe(run.opening);
  });

  it('avoids recent repeats even at the final shuffle and never escapes the band', () => {
    const deck = new GauntletDeck(seed());
    const history: string[] = [];
    const top = content.filter(p => p.rating >= 2200).length;
    for (let i = 0; i < 900; i++) {
      const p = deck.draw(i);
      const { min, max } = gauntletBand(i);
      expect(p.rating).toBeGreaterThanOrEqual(min);
      expect(p.rating).toBeLessThanOrEqual(max);
      expect(history.slice(-10)).not.toContain(p.id);
      if (history.includes(p.id) && new Set(history).size === history.length) {
        expect(new Set(history.filter(id => content.find(c => c.id === id)!.rating >= 2200)).size).toBe(top);
      }
      history.push(p.id);
    }
    expect(new Set(history.slice(0, 60)).size).toBe(60);
  });

  it('mixes motifs instead of repeating the first tactic in the pool', () => {
    const deck = new GauntletDeck(() => 0);
    const first = deck.draw(0);
    const next = deck.draw(1);
    expect(first.themes).toContain('mateIn1');
    expect(next.themes).not.toContain('mateIn1');
  });
});

function miss(run: GauntletRun): Move {
  const chess = new Chess(run.fen);
  return chess.moves({ verbose: true }).find(m => playPuzzleTurn(run.puzzle, run.fen, run.step, m.lan)?.verdict === 'wrong')!;
}

describe('Gauntlet runs', () => {
  it('counts whole solutions once, commits replies and remains playable beyond the Keep', () => {
    const run = new GauntletRun({ best: 12, random: seed() });
    for (let score = 0; score < 70; score++) {
      const { puzzle } = run;
      const board = new Chess(puzzle.fen);
      board.move(uciMove(puzzle.moves[0]));
      expect(run.fen).toBe(board.fen());
      expect(run.solver).toBe(board.turn());
      expect(run.solution()).toEqual([]);
      run.next();
      expect(run.puzzle).toBe(puzzle);
      for (let i = 1; i < puzzle.moves.length; i += 2) {
        expect(run.streak).toBe(score);
        const turn = run.play(puzzle.moves[i])!;
        board.move(uciMove(puzzle.moves[i]));
        if (turn.reply) board.move(uciMove(puzzle.moves[i + 1]));
        expect(run.fen).toBe(board.fen());
      }
      expect(run.status).toBe('cleared');
      expect(run.streak).toBe(score + 1);
      expect(run.play(puzzle.moves.at(-1)!)).toBeNull();
      expect(run.streak).toBe(score + 1);
      run.next();
      expect(run.status).toBe('solving');
      expect(run.step).toBe(0);
      expect(run.previousBest).toBe(12);
    }
  });

  it('ignores impossible moves, ends on one legal miss and reviews from the missed step without credit', () => {
    const run = new GauntletRun({ companion: 'b', best: 8, random: seed() });
    while (run.puzzle.moves.length < 4) {
      run.play(run.puzzle.moves[1]);
      run.next();
    }
    const before = run.streak;
    expect(run.play('a1a1')).toBeNull();
    expect(run.play('')).toBeNull();
    expect(run.play(run.puzzle.moves[1] + 'extra')).toBeNull();
    expect(run.status).toBe('solving');
    expect(run.play(run.puzzle.moves[1])?.verdict).toBe('correct');
    const fen = run.fen;
    expect(run.play(miss(run).lan)?.verdict).toBe('wrong');
    expect(run.status).toBe('over');
    expect(run.play(run.puzzle.moves[3])).toBeNull();
    run.next();
    expect(run.fen).toBe(fen);
    expect(run.solution()[0].before).toBe(fen);
    expect(run.solution().map(m => m.lan)).toEqual(run.puzzle.moves.slice(3));
    expect(run.streak).toBe(before);
  });

  it('accepts other immediate mates and requires an explicit promotion choice', () => {
    const mate = content.find(p => p.moves.length === 2 &&
      new Chess(puzzleStart(p).fen).moves().filter(m => m.endsWith('#')).length > 1)!;
    const start = puzzleStart(mate);
    const alt = new Chess(start.fen).moves({ verbose: true }).find(m => m.san.endsWith('#') && m.lan !== mate.moves[1])!;
    expect(playPuzzleTurn(mate, start.fen, 0, alt.lan)?.verdict).toBe('solved');
    const promote = content.find(p => p.moves[1].length === 5)!;
    expect(playPuzzleTurn(promote, puzzleStart(promote).fen, 0, promote.moves[1].slice(0, 4))).toBeNull();
  });

  it('uses a chosen companion or picks a companion for the whole run', () => {
    for (const companion of ['n', 'b', 'r'] as const)
      expect(new GauntletRun({ best: 0, companion }).companion).toBe(companion);
    expect([0, .4, .9].map(n => new GauntletRun({ best: 0, random: () => n }).companion)).toEqual(['n', 'b', 'r']);
  });
  it('gives a single short cheer at three, each five, and the first new record', () => {
    for (const id of ['n', 'b', 'r'] as const) {
      const { cheers, end, record } = GAUNTLET_LINES[id];
      expect([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 15].filter(n => gauntletCheer(id, n, 6))).toEqual([3, 5, 7, 10, 15]);
      expect(gauntletCheer(id, 1, 0)).toBeNull();
      expect(gauntletCheer(id, 5, 4)).toBe(record);
      expect(gauntletCheer(id, 3, 0, cheers[0], () => 0)).not.toBe(cheers[0]);
      for (const line of [...cheers, end, record]) expect(line.split(' ').length).toBeLessThan(8);
    }
  });
});

describe('Gauntlet run comparisons', () => {
  it('leaves the crown with Best on the first run and until the next run ties it', () => {
    const home = { nextGem: null, won: false, justWon: false };
    expect(gauntletCrown(0, 0)).toEqual(home);
    expect(gauntletCrown(1, 0)).toEqual(home);
    expect(gauntletCrown(25, 0)).toEqual(home);
    expect(gauntletCrown(0, 8)).toEqual(home);
    expect(gauntletCrown(7, 8)).toEqual(home);
  });

  it('crowns the next empty gem at a tie, even as the row resets', () => {
    for (const [score, nextGem] of [[1, 1], [5, 0], [8, 3], [9, 4], [10, 0], [25, 0], [30, 0], [102, 2]]) {
      expect(gauntletCrown(score, score)).toEqual({ nextGem, won: false, justWon: false });
    }
  });

  it('awards the crown once and keeps it through later solves and opponents', () => {
    expect(gauntletCrown(9, 8)).toEqual({ nextGem: null, won: true, justWon: true });
    expect(gauntletCrown(10, 8)).toEqual({ nextGem: null, won: true, justWon: false });
    expect(gauntletCrown(30, 8)).toEqual({ nextGem: null, won: true, justWon: false });
    expect(gauntletCrown(5, 4)).toEqual({ nextGem: null, won: true, justWon: true });
  });

  it('places each streak with an opponent and keeps the Lich King past 25', () => {
    expect([0, 4, 5, 9, 10, 24, 25, 99].map(opponentIndex)).toEqual([0, 0, 1, 1, 2, 4, 5, 5]);
    expect(OPPONENTS[opponentIndex(12)]).toBe(gauntletBand(12).region);
  });

  it('marks arrivals only on an opponent change, even when the best was set well before the King', () => {
    expect(opponentArrival(0, 0)).toBeNull();
    expect(opponentArrival(5, 0)).toBe('new');
    expect(opponentArrival(5, 7)).toBe('returning');
    expect(opponentArrival(10, 7)).toBe('new');
    expect(opponentArrival(11, 7)).toBeNull();
    expect(opponentArrival(25, 6)).toBe('new');
    expect(opponentArrival(30, 6)).toBeNull();
    expect(opponentArrival(30, 27)).toBeNull();
  });

  it('compares a finished run with the best that stood when it began', () => {
    expect(gauntletOutcome(0, 0)).toEqual({ kind: 'over', gap: 0, reached: 0, bestReached: 0, unlocked: [] });
    expect(gauntletOutcome(3, 0)).toEqual({ kind: 'record', gap: 0, reached: 0, bestReached: 0, unlocked: [] });
    expect(gauntletOutcome(12, 4)).toEqual({ kind: 'record', gap: 0, reached: 2, bestReached: 2, unlocked: [1, 2] });
    expect(gauntletOutcome(8, 8).kind).toBe('tie');
    expect(gauntletOutcome(9, 11)).toEqual({ kind: 'close', gap: 2, reached: 1, bestReached: 2, unlocked: [] });
    expect(gauntletOutcome(2, 11)).toMatchObject({ kind: 'over', gap: 9 });
    expect(gauntletOutcome(0, 1)).toMatchObject({ kind: 'over', gap: 1 });
  });
});
