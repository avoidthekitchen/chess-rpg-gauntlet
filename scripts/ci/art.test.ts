import { existsSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COURSE_CAST } from '../../src/game/courseCast';
import { OPPONENTS } from '../../src/game/gauntlet';
import { crestFile } from '../../src/ui/courseArt';
import { CHARACTER_PORTRAITS } from '../../src/ui/speaker';

describe('shipped chapter art', () => {
  it('has complete token colours, source cutouts and portraits before species labels are enabled', () => {
    const pieces = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
    for (const cast of Object.values(COURSE_CAST)) if (cast.speciesArt) {
      for (const piece of pieces) {
        for (const suffix of ['', '-w', '-b']) {
          const name = suffix ? `token-${piece}-${cast.speciesArt}${suffix}` : `${piece}-${cast.speciesArt}`;
          expect(existsSync(new URL(`../../public/sprites/${name}.webp`, import.meta.url)), name).toBe(true);
        }
        const cutout = `token-${piece}-${cast.speciesArt}.png`;
        expect(existsSync(new URL(`../../art/tokens/${cutout}`, import.meta.url)), cutout).toBe(true);
      }
    }
    for (const character of CHARACTER_PORTRAITS) {
      expect(existsSync(new URL(`../../public/sprites/${character}.webp`, import.meta.url)), character).toBe(true);
    }
  });

  it('ships a small head crest for every Gauntlet opponent', () => {
    for (const file of OPPONENTS.map(crestFile)) {
      const url = new URL(`../../public/sprites/${file}`, import.meta.url);
      expect(existsSync(url), file).toBe(true);
      expect(statSync(url).size, file).toBeLessThanOrEqual(12 * 1024);
    }
  });

  it('keeps the encoded Kingsroad background within its 250 KiB transfer budget', () => {
    const file = new URL('../../public/backgrounds/map-region2.webp', import.meta.url);
    expect(statSync(file).size).toBeLessThanOrEqual(250 * 1024);
  });
});
