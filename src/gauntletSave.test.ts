import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GAUNTLET_CRESTS_KEY, GAUNTLET_KEY, GauntletBest, gauntletCrests } from './gauntletSave';
import { JOURNEY_KEY, clearJourney } from './journeySave';

describe('Gauntlet local best', () => {
  const values = new Map<string, string>();
  beforeEach(() => {
    values.clear();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => values.get(k) ?? null,
      setItem: (k: string, v: string) => values.set(k, v),
      removeItem: (k: string) => values.delete(k),
    });
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules(); });

  it('isolates staging and each chapter preview and ignores previews in production', async () => {
    const load = async (mode: string, search: string) => {
      vi.stubEnv('DEV', false);
      vi.stubEnv('MODE', mode);
      vi.stubGlobal('location', { search });
      vi.resetModules();
      return (await import('./gauntletSave')).gauntletBest;
    };
    const live = await load('production', '');
    live.record(8);
    const staging = await load('staging', '');
    expect(staging.score).toBe(0);
    staging.record(5);
    const chapter = await load('staging', '?region=3');
    expect(chapter.score).toBe(0);
    chapter.record(11);
    expect((await load('staging', '?region=finale')).score).toBe(0);
    expect((await load('staging', '?region=3')).score).toBe(11);
    expect((await load('staging', '')).score).toBe(5);
    expect((await load('production', '?region=3')).score).toBe(8);
  });

  it('raises the record across reloads without touching other saves, even when journey progress is reset', () => {
    const best = new GauntletBest();
    values.set(JOURNEY_KEY, 'the journey');
    values.set('gauntlet-save-v1', 'old campaign');
    values.set('pawnshire-staging-gauntlet-best-v1', '20');
    expect(best.score).toBe(0);
    best.record(6);
    best.record(2);
    expect(values.get(JOURNEY_KEY)).toBe('the journey');
    expect(values.get('gauntlet-save-v1')).toBe('old campaign');
    expect(values.get('pawnshire-staging-gauntlet-best-v1')).toBe('20');
    clearJourney();
    expect(new GauntletBest().score).toBe(6);
    expect(best.temporary).toBe(false);
    values.set(GAUNTLET_KEY, '12');
    best.record(7);
    expect(best.score).toBe(12);
    expect(values.get(GAUNTLET_KEY)).toBe('12');
  });

  it('ignores corrupt values and invalid scores', () => {
    const best = new GauntletBest();
    for (const value of ['3e2', '4.5', '-2', 'NaN', 'Infinity', '1bad', '{}', '9007199254740992']) {
      values.set(GAUNTLET_KEY, value);
      expect(best.score).toBe(0);
    }
    for (const n of [NaN, 1.5, -8, Infinity, 2 ** 54]) best.record(n);
    expect(best.score).toBe(0);
    best.record(1);
    expect(values.get(GAUNTLET_KEY)).toBe('1');
  });

  it('remembers the best during the session when storage is blocked', () => {
    vi.stubGlobal('localStorage', undefined);
    const best = new GauntletBest();
    best.record(4);
    best.record(3);
    expect(best.score).toBe(4);
    expect(best.temporary).toBe(true);
  });

  it('remembers revealed crests beside the best, only ever counting up to six', () => {
    expect(GAUNTLET_CRESTS_KEY).toBe('pawnshire-gauntlet-crests-v1');
    expect(gauntletCrests.shown).toBe(0);
    gauntletCrests.show(2);
    gauntletCrests.show(1);
    gauntletCrests.show(7);
    expect(gauntletCrests.shown).toBe(2);
    for (const value of ['0', '7', 'x', '2.5']) {
      values.set(GAUNTLET_CRESTS_KEY, value);
      expect(gauntletCrests.shown).toBe(0);
    }
  });
});
