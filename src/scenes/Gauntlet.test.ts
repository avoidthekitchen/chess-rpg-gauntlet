import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '../audio/engine';
import { GAUNTLET_PUZZLES } from '../game/gauntlet';
import { GAUNTLET_LINES } from '../game/gauntletCheers';
import { puzzleStart } from '../game/puzzle';
import { gauntletBest } from '../gauntletSave';
import { GauntletScene } from './Gauntlet';

vi.mock('phaser', () => ({ default: { Scene: class {} } }));

// Exercise the scene's real run and caption lifetimes without a canvas or an audio device.
function start() {
  const scene = new GauntletScene();
  const turn = vi.fn();
  Object.assign(scene, { chosen: 'b', hud: { showGame() {}, position() {}, turn } });
  scene['startRun']();
  return { scene, turn: turn.mockClear() };
}

describe('Gauntlet companion audio', () => {
  const { cheers, record, end } = GAUNTLET_LINES.b;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('localStorage', { getItem: () => null });
    vi.spyOn(audio, 'setScape').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('warms only the chosen voice, including the record and end lines', () => {
    const prefetch = vi.spyOn(audio, 'prefetch');
    start();
    expect(prefetch).toHaveBeenCalledExactlyOnceWith([...cheers, record, end].map(line => ({ role: 'ollie', line })));
  });

  function solve(streak: number, previousBest: number) {
    const { scene } = start();
    const puzzle = GAUNTLET_PUZZLES.find(p => p.moves.length === 2 && p.moves[1].length === 4)!;
    const { fen, solver } = puzzleStart(puzzle);
    const run = scene['run'];
    Object.assign(run, { puzzle, fen, solver, streak, previousBest });
    Object.assign(scene, { animate: async () => {}, requestLayout() {} });
    Object.assign(scene['hud'], { solved: vi.fn() });
    const save = vi.spyOn(gauntletBest, 'record').mockImplementation(() => {});
    vi.spyOn(gauntletBest, 'score', 'get').mockReturnValue(Math.max(streak + 1, previousBest));
    const sound = vi.spyOn(audio, 'sfx').mockImplementation(() => {});
    vi.spyOn(audio, 'speak').mockResolvedValue(false);

    const turn = scene['attempt'](puzzle.moves[1]);
    return { scene, run, save, sound, turn };
  }

  it('wins the crown on a fifth solve with one scoring note and the usual 140 ms hold', async () => {
    const { scene, run, save, sound, turn } = solve(4, 4);
    expect(save).toHaveBeenCalledExactlyOnceWith(5);
    await vi.advanceTimersByTimeAsync(139);
    expect(run.status).toBe('cleared');
    expect(scene['hud'].solved).toHaveBeenCalledExactlyOnceWith(run, 5, true, expect.any(Boolean));
    expect(sound).toHaveBeenCalledExactlyOnceWith('star', expect.objectContaining({ rate: 2 }));
    await vi.advanceTimersByTimeAsync(1);
    expect(run.status).toBe('solving');
    await turn;
    expect(run.previousBest).toBe(4);
    expect(scene['line']).toBe(record);
    scene['cancel']();
  });

  it.each([
    { score: 25, best: 6, entrance: ['fly', 'stomp-land', 'promote'] },
    { score: 25, best: 27, entrance: ['fly', 'stomp-land'] },
    { score: 30, best: 6, entrance: [] },
    { score: 35, best: 6, entrance: [] },
  ])('plays the fifth-solve cue at $score and an entrance only when the opponent changes (best $best)', async ({ score, best, entrance }) => {
    const { scene, sound, turn } = solve(score - 1, best);
    await vi.advanceTimersByTimeAsync(140);
    await turn;
    expect(sound.mock.calls.map(([name]) => name)).toEqual(['star', 'sting-wave', ...entrance]);
    scene['cancel']();
  });

  it('restores the caption when a slow recording starts without cancelling the download', async () => {
    const { scene, turn } = start();
    const hush = vi.spyOn(audio, 'hush');
    let play!: () => void;
    let finish!: () => void;
    vi.spyOn(audio, 'speak').mockImplementation((_role, _line, onStart) => new Promise(resolve => {
      play = () => onStart?.(1.5);
      finish = () => resolve(true);
    }));
    const pending = scene['cheer'](record);
    expect(scene['line']).toBe(record);
    await vi.advanceTimersByTimeAsync(3000);
    expect(hush).not.toHaveBeenCalled();
    expect(scene['line']).toBeNull();
    play();
    expect(scene['line']).toBe(record);
    finish();
    await pending;
    expect(scene['line']).toBeNull();
    expect(turn.mock.calls.map(call => call.slice(2))).toEqual([[null, 'caption'], [record, 'caption'], [null, 'caption']]);
  });

  it('keeps a playing line visible until its last word', async () => {
    const { scene, turn } = start();
    vi.spyOn(audio, 'speaking', 'get').mockReturnValue(true);
    vi.spyOn(audio, 'speak').mockImplementation(() => new Promise(resolve => setTimeout(() => resolve(true), 2500)));
    void scene['cheer'](cheers[2]);
    await vi.advanceTimersByTimeAsync(2400);
    expect(scene['line']).toBe(cheers[2]);
    expect(turn).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(100);
    expect(scene['line']).toBeNull();
    expect(turn).toHaveBeenCalledOnce();
  });

  it('keeps muted captions readable and never lets an old cheer erase a newer one', async () => {
    vi.spyOn(audio, 'voicesOn', 'get').mockReturnValue(false);
    const prefetch = vi.spyOn(audio, 'prefetch');
    vi.spyOn(audio, 'speak').mockResolvedValue(false);
    const { scene, turn } = start();
    expect(prefetch).not.toHaveBeenCalled();
    void scene['cheer'](cheers[0]);
    await vi.advanceTimersByTimeAsync(1000);
    void scene['cheer'](record);
    await vi.advanceTimersByTimeAsync(2199);
    expect(scene['line']).toBe(record);
    expect(turn).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(scene['line']).toBeNull();
    expect(turn).toHaveBeenCalledOnce();
  });

  it('cancels speech on retry without redrawing from a stale callback', async () => {
    const { scene, turn } = start();
    const hush = vi.spyOn(audio, 'hush');
    const pending = scene['cheer'](record);
    scene['startRun']();
    expect(hush).toHaveBeenCalledOnce();
    turn.mockClear();
    await pending;
    expect(turn).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('Gauntlet retries', () => {
  beforeEach(() => {
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('localStorage', { getItem: () => null, setItem() {} });
    vi.spyOn(audio, 'setScape').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const scene = (companion?: 'n' | 'b' | 'r') => {
    const s = new GauntletScene();
    Object.assign(s, { chosen: companion, hud: { root: {}, showGame() {}, position() {}, turn() {}, finish: () => ({ kind: 'over', unlocked: [] }), clearReveal() {} } });
    s['startRun']();
    return s;
  };

  it('keeps the first companion for the whole visit when no journey chose one', () => {
    const s = scene();
    const first = s['run'].companion;
    for (let i = 0; i < 6; i++) s['startRun']();
    expect(s['run'].companion).toBe(first);
  });

  it('deals the next run while the result shows, and Play again uses it at once', () => {
    const s = scene('n');
    s['run'].status = 'over';
    vi.spyOn(audio, 'speak').mockResolvedValue(false);
    s['result']();
    const ready = s['nextRun'];
    expect(ready).toBeDefined();
    s['startRun']();
    expect(s['run']).toBe(ready);
    expect(s['nextRun']).toBeUndefined();
  });

  it('never reuses a deal that carries a best older than the saved one', () => {
    const s = scene('r');
    s['run'].status = 'over';
    vi.spyOn(audio, 'speak').mockResolvedValue(false);
    s['result']();
    const stale = s['nextRun']!;
    vi.stubGlobal('localStorage', { getItem: () => '9', setItem() {} });
    s['startRun']();
    expect(s['run']).not.toBe(stale);
    expect(s['run'].previousBest).toBe(9);
  });

  it('never brings a run dealt for one companion to a visit with another', () => {
    const s = scene('n');
    s['run'].status = 'over';
    vi.spyOn(audio, 'speak').mockResolvedValue(false);
    s['result']();
    expect(s['nextRun']!.companion).toBe('n');
    s['chosen'] = 'b';
    s['startRun']();
    expect(s['run'].companion).toBe('b');
  });

  it('opens the music again on every way out of a missed run', () => {
    const muffle = vi.spyOn(audio, 'muffle');
    const s = scene('b');
    expect(muffle).toHaveBeenLastCalledWith(false);
    s['run'].status = 'over';
    vi.spyOn(audio, 'speak').mockResolvedValue(false);
    s['result']();
    expect(muffle).toHaveBeenLastCalledWith(true);
    s['startRun']();
    expect(muffle).toHaveBeenLastCalledWith(false);
  });
});
