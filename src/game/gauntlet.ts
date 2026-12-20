import { Chess, type Color } from 'chess.js';
import type { StarterType } from './companions';
import { playPuzzleTurn, puzzleStart, uciMove, type PublishedPuzzle, type Puzzle } from './puzzle';
import positions from './gauntletPuzzles.json';

export const GAUNTLET_PUZZLES: readonly PublishedPuzzle[] = positions;
export const STAGE_LENGTH = 5;
/** The six opponents in the order a run meets them. */
export const OPPONENTS = ['r1', 'r2', 'r3', 'r4', 'r5', 'finale'] as const;
export type Opponent = (typeof OPPONENTS)[number];

/** The opponent faced at this streak, as a position in OPPONENTS. */
export const opponentIndex = (streak: number) => Math.min(Math.floor(Math.max(0, streak) / STAGE_LENGTH), OPPONENTS.length - 1);

/** A first run sets the mark. On a tie the next puzzle can win the crown,
 * including the first puzzle of a new group. Only the first win earns a flourish. */
export function gauntletCrown(streak: number, previousBest: number) {
  const won = previousBest > 0 && streak > previousBest;
  return {
    nextGem: previousBest > 0 && streak === previousBest ? streak % STAGE_LENGTH : null,
    won,
    justWon: won && streak === previousBest + 1,
  };
}

/** Only the solve that changes opponents gets an entrance. The King stays after 25. */
export function opponentArrival(streak: number, previousBest: number) {
  const current = opponentIndex(streak);
  if (current === opponentIndex(streak - 1)) return null;
  return current > opponentIndex(previousBest) ? 'new' : 'returning';
}

export interface GauntletOutcome {
  kind: 'record' | 'tie' | 'close' | 'over';
  /** Puzzles still needed to tie the previous best. Zero on a record or tie. */
  gap: number;
  /** Opponents as OPPONENTS positions: the one that ended this run, and the one that ended the best run. */
  reached: number;
  bestReached: number;
  /** Opponents this run met for the first time, if any. */
  unlocked: number[];
}

/** How a finished run compares with the best that stood when it started. Close means within two. */
export function gauntletOutcome(streak: number, previousBest: number): GauntletOutcome {
  const reached = opponentIndex(streak);
  const before = opponentIndex(previousBest);
  const record = streak > previousBest;
  const gap = Math.max(0, previousBest - streak);
  const kind = record ? 'record' : !gap && streak > 0 ? 'tie' : gap <= 2 && streak > 0 ? 'close' : 'over';
  const unlocked = Array.from({ length: Math.max(0, reached - before) }, (_, i) => before + 1 + i);
  return { kind, gap, reached, bestReached: Math.max(reached, before), unlocked };
}

/** A band's index is determined by *completed* boards. The Lich King stays on past 25. */
export function gauntletBand(streak: number) {
  const index = Math.floor(streak / STAGE_LENGTH);
  const min = Math.min(2200, 400 + 150 * index);
  return {
    region: OPPONENTS[opponentIndex(streak)],
    min, max: min + (index < 4 ? 249 : 299),
  };
}

const pick = <T>(items: readonly T[], random: () => number) => items[Math.floor(random() * items.length)];

/** Tags guide variety only. They never change the solution or give away a tactic. */
const motifs = ['promotion', 'fork', 'pin', 'skewer', 'discoveredCheck', 'discoveredAttack', 'deflection',
  'attraction', 'backRankMate', 'mateIn1', 'mateIn2', 'mateIn3', 'sacrifice', 'hangingPiece', 'advancedPawn'];
const motif = (p: Puzzle) => motifs.find(t => p.themes.includes(t)) ?? 'material';

export class GauntletDeck {
  private used = new Set<string>();
  private recent: string[] = [];
  private previous?: string;

  constructor(private random = Math.random) {}

  draw(streak: number, avoidOpening?: string): Puzzle {
    const { min, max } = gauntletBand(streak);
    const pool = GAUNTLET_PUZZLES.filter(p => p.rating >= min && p.rating <= max &&
      (streak !== 0 || (p.moves.length <= 4 && p.id !== avoidOpening)));
    let fresh = pool.filter(p => !this.used.has(p.id));
    if (!fresh.length) {
      // Only the last band can run out. Shuffle it again, keeping the last few
      // boards out of the next draw even across the shuffle boundary.
      this.used.clear();
      fresh = pool;
    }
    const eligible = fresh.filter(p => !this.recent.includes(p.id));
    const varied = eligible.filter(p => motif(p) !== this.previous);
    const puzzle = pick(varied.length ? varied : eligible, this.random);
    this.used.add(puzzle.id);
    this.previous = motif(puzzle);
    this.recent.push(puzzle.id);
    if (this.recent.length > 10) this.recent.shift();
    return puzzle;
  }
}

interface RunOptions {
  companion?: StarterType;
  best: number;
  avoidOpening?: string;
  random?: () => number;
}

/** A run is ephemeral. The only persistent achievement is the highest count of solved puzzles. */
export class GauntletRun {
  readonly companion: StarterType;
  readonly previousBest: number;
  readonly opening: string;
  private deck: GauntletDeck;
  streak = 0;
  status: 'solving' | 'cleared' | 'over' = 'solving';
  puzzle!: Puzzle;
  solver!: Color;
  fen = '';
  step = 0;

  constructor({ companion, best, avoidOpening, random = Math.random }: RunOptions) {
    this.companion = companion ?? pick(['n', 'b', 'r'] as const, random);
    this.previousBest = best;
    this.deck = new GauntletDeck(random);
    this.deal(avoidOpening);
    this.opening = this.puzzle.id;
  }

  private deal(avoidOpening?: string) {
    this.puzzle = this.deck.draw(this.streak, avoidOpening);
    const start = puzzleStart(this.puzzle);
    this.solver = start.solver;
    this.fen = start.fen;
    this.step = 0;
    this.status = 'solving';
  }

  /** Settle before presentation. Keep the pre-miss position for optional review. */
  play(uci: string) {
    if (this.status !== 'solving') return null;
    const turn = playPuzzleTurn(this.puzzle, this.fen, this.step, uci);
    if (!turn) return null;
    if (turn.verdict === 'wrong') this.status = 'over';
    else {
      this.fen = (turn.reply ?? turn.move).after;
      if (turn.verdict === 'solved') {
        this.streak++;
        this.status = 'cleared';
      } else this.step++;
    }
    return turn;
  }

  next() {
    if (this.status === 'cleared') this.deal();
  }

  /** Only the missed decision and remaining replies. Viewing them never earns credit. */
  solution() {
    if (this.status !== 'over') return [];
    const chess = new Chess(this.fen);
    return this.puzzle.moves.slice(1 + 2 * this.step).map(uci => chess.move(uciMove(uci)));
  }
}
