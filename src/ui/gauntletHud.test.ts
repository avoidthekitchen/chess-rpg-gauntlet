import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { GAUNTLET_PUZZLES } from '../game/gauntlet';
import { puzzleStart } from '../game/puzzle';
import { describeMove, missFeedback, turnPrompt } from './gauntletHud';

describe('Gauntlet reply announcements', () => {
  it('identifies both squares so a player can follow the reply without moving focus', () => {
    const board = new Chess('4r1k1/5p2/5P2/1p4P1/7p/1pr5/3R2K1/1B6 b - - 1 44');
    board.move('e8e3');
    board.move('d2d8');
    const reply = board.move('e3e8');
    const run = { solver: board.turn(), step: 1, streak: 3, previousBest: 3 };
    expect(turnPrompt(run, false, 'Well observed.', reply)).toEqual({
      label: 'White to move', message: 'Well observed.', announcement: 'Black rook from e3 to e8. White to move.',
    });
    expect(turnPrompt(run, false, null, 'caption')).toEqual({
      label: 'White to move', message: 'Good move. Keep going!', announcement: null,
    });
    expect(describeMove(reply)).toBe('Black rook to e8.');
  });

  it('announces the streak and the opening rule on a fresh puzzle, including checks', () => {
    const run = { solver: 'b' as const, step: 0, streak: 0, previousBest: 0 };
    expect(turnPrompt(run, true, null, 'puzzle').announcement).toBe('Streak 0. Black in check! Find the best move. One miss ends the run.');
  });

  it('says when the next solve sets a new best, but never on a first run or mid-puzzle', () => {
    const tied = { solver: 'w' as const, step: 0, streak: 6, previousBest: 6 };
    expect(turnPrompt(tied, false, null, 'puzzle').message).toBe('One more for a new best!');
    expect(turnPrompt({ ...tied, step: 1 }, false, null, 'caption').message).toBe('Good move. Keep going!');
    expect(turnPrompt({ ...tied, streak: 5 }, false, null, 'puzzle').message).toBe('Find the best move.');
    expect(turnPrompt({ ...tied, streak: 0, previousBest: 0 }, false, null, 'puzzle').message).toBe('Find the best move. One miss ends the run.');
    expect(turnPrompt(tied, false, 'Hop to it!', 'caption').message).toBe('Hop to it!');
  });

  it('announces a tie over a fifth-solve cheer without repeating it as the caption clears', () => {
    const run = { solver: 'b' as const, step: 0, streak: 5, previousBest: 5 };
    expect(turnPrompt(run, true, 'Hop to it!', 'puzzle')).toEqual({
      label: 'Black in check!', message: 'Hop to it!',
      announcement: 'Streak 5. Black in check! One more for a new best!',
    });
    expect(turnPrompt(run, true, null, 'caption').announcement).toBeNull();
  });

  it('names the old best once when the crown moves to the streak', () => {
    const run = { solver: 'w' as const, step: 0, streak: 9, previousBest: 8 };
    expect(turnPrompt(run, false, 'Well played.', 'puzzle').announcement)
      .toBe('New best! 9. Old best 8. White to move. Well played.');
    expect(turnPrompt({ ...run, streak: 10 }, false, null, 'puzzle').announcement)
      .toBe('Streak 10. White to move. Find the best move.');
    expect(turnPrompt({ ...run, streak: 1, previousBest: 0 }, false, null, 'puzzle').announcement)
      .toBe('Streak 1. White to move. Find the best move.');
  });

  it('names captures, checks and the castling king’s route', () => {
    const board = new Chess('4k3/8/8/8/8/8/4p3/4R1K1 w - - 0 1');
    expect(describeMove(board.move('e1e2'), 'route')).toBe('White rook from e1 takes pawn on e2. Check!');
    const castle = new Chess('r3k3/8/8/8/8/8/8/6K1 b q - 0 1');
    expect(describeMove(castle.move('e8c8'), 'route')).toBe('Black castles queenside, king from e8 to c8.');
  });
});

describe('Gauntlet miss feedback', () => {
  function miss(id: string, move: string) {
    const { fen, solution } = puzzleStart(GAUNTLET_PUZZLES.find(p => p.id === id)!);
    const answer = new Chess(fen).move(solution[0]);
    return { ...missFeedback(answer, new Chess(fen).move(move)), answer: describeMove(answer, 'route') };
  }

  it('marks the wrong destination unless two pieces can reach the answer square', () => {
    expect(miss('030o8', 'f8f7').mark).toBe('f7');
    expect(miss('030o8', 'f2f3')).toEqual({
      mark: 'f2', message: 'Move the rook from f8.', answer: 'Black rook from f8 to f3. Check!',
    });
  });

  it('names the right promotion without marking either correct square as wrong', () => {
    expect(miss('1Cwwp', 'e7e8n')).toEqual({
      mark: null, message: 'Promote to a queen.', answer: 'White pawn from e7 to e8, promotes to queen. Checkmate!',
    });
    expect(miss('0D1rh', 'g2g1b')).toMatchObject({ mark: null, message: 'Promote to a knight.' });
  });
});

describe('Gauntlet solution captions', () => {
  it('names the moving side and the captured piece and reports a mate only when it happens', () => {
    const board = new Chess('7k/6pp/8/8/8/8/1p1r4/1R4K1 w - - 0 1');
    expect(describeMove(board.move('b1b2'))).toBe('White rook takes pawn on b2.');
    expect(describeMove(board.move('d2d1'))).toBe('Black rook to d1. Check!');
    const mate = new Chess('7k/6pp/8/8/8/8/6PP/1R4K1 w - - 0 1');
    expect(describeMove(mate.move('b1b8'))).toBe('White rook to b8. Checkmate!');
  });
  it('distinguishes en passant, promotion and castling with check', () => {
    const ep = new Chess();
    for (const san of ['e4', 'h5', 'e5', 'd5']) ep.move(san);
    expect(describeMove(ep.move('exd6'))).toBe('White pawn takes en passant on d6.');
    const promote = new Chess('8/3KPk2/5Pp1/3p2Pp/p1p4P/r7/8/8 w - - 1 47');
    expect(describeMove(promote.move('e7e8q'))).toBe('White pawn to e8, promotes to queen. Checkmate!');
    const castle = new Chess('5k2/8/8/8/8/8/8/4K2R w K - 0 1');
    expect(describeMove(castle.move('e1g1'))).toBe('White castles kingside. Check!');
  });
});
