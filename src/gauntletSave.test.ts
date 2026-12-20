import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GAUNTLET_CRESTS_KEY, GAUNTLET_KEY, GauntletBest, GauntletCrests } from './gauntletSave';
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

  it('keeps the first meeting through a zero-solve run and reload without setting a best', () => {
    const crests = new GauntletCrests();
    expect(crests.reached(0)).toBe(0);
    expect(values.has(GAUNTLET_CRESTS_KEY)).toBe(false);
    crests.meetFirst();
    const title = new GauntletCrests();
    expect(title.reached(0)).toBe(1);
    expect(title.shown).toBe(0);
    title.show(1);
    const again = new GauntletCrests();
    again.meetFirst();
    expect(again.reached(0)).toBe(1);
    expect(again.shown).toBe(1);
    expect(values.has(GAUNTLET_KEY)).toBe(false);
  });

  it('keeps crests for this visit when storage is blocked', () => {
    vi.stubGlobal('localStorage', undefined);
    const crests = new GauntletCrests();
    crests.meetFirst();
    expect(crests.reached(0)).toBe(1);
    crests.show(1);
    crests.meetFirst();
    expect(crests.shown).toBe(1);
  });

  it('remembers revealed crests beside the best, only ever counting up to six', () => {
    const crests = new GauntletCrests();
    expect(GAUNTLET_CRESTS_KEY).toBe('pawnshire-gauntlet-crests-v1');
    expect(crests.shown).toBe(0);
    expect(crests.reached(5)).toBe(2);
    crests.show(2);
    crests.meetFirst();
    crests.show(1);
    crests.show(7);
    expect(new GauntletCrests().shown).toBe(2);
    for (const value of ['7', 'x', '2.5', '-1', '']) {
      values.set(GAUNTLET_CRESTS_KEY, value);
      const reloaded = new GauntletCrests();
      expect(reloaded.shown).toBe(0);
      expect(reloaded.reached(0)).toBe(0);
    }
  });
});
