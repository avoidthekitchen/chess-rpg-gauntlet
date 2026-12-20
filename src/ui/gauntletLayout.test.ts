import { describe, expect, it } from 'vitest';
import { gauntletLayout } from './gauntletLayout';

const noInset = { top: 0, left: 0, right: 0, bottom: 0 };
const phone = { top: 47, left: 0, right: 0, bottom: 34 };
const landscape = { top: 0, left: 47, right: 47, bottom: 21 };

describe('Gauntlet layout', () => {
  it.each([
    [1280, 800, noInset], [375, 812, noInset], [375, 553, noInset], [844, 390, noInset],
    [320, 480, noInset], [480, 320, noInset], [910, 522, noInset], [393, 852, phone], [844, 390, landscape], [568, 320, noInset],
    [768, 1024, phone], [1024, 768, landscape], [800, 800, noInset], [1920, 1080, noInset],
  ] as const)('reserves space outside the board for every cheer and control at %i×%i', (w, h, safe) => {
    const { info, board, prompt, wide, header } = gauntletLayout(w, h, safe);
    for (const area of [board, info, prompt]) {
      expect(area.x).toBeGreaterThanOrEqual(safe.left);
      expect(area.y).toBeGreaterThanOrEqual(header + safe.top);
      expect(area.x + area.width).toBeLessThanOrEqual(w - safe.right);
      expect(area.y + area.height).toBeLessThanOrEqual(h - safe.bottom);
    }
    expect(info.y + info.height).toBeLessThan(prompt.y);
    if (wide) {
      expect(board.x + board.width).toBeLessThan(info.x);
      expect(board.x + board.width).toBeLessThan(prompt.x);
    } else {
      expect(info.y + info.height).toBeLessThan(board.y);
      expect(board.y + board.height).toBeLessThan(prompt.y);
    }
    expect(board.width).toBeGreaterThan(Math.min(w, h) * .67);
    expect(prompt.height).toBeGreaterThan(64);
  });
});
