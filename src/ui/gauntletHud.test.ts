import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { describeMove } from './gauntletHud';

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
