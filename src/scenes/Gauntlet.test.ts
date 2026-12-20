import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '../audio/engine';
import { GAUNTLET_LINES } from '../game/gauntletCheers';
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
