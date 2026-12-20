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

  it('lets a slow recording finish before clearing its caption', async () => {
    const { scene, turn } = start();
    const hush = vi.spyOn(audio, 'hush');
    let finish!: () => void;
    vi.spyOn(audio, 'speak').mockReturnValue(new Promise(resolve => { finish = () => resolve(true); }));
    const pending = scene['cheer'](record);
    await vi.advanceTimersByTimeAsync(3000);
    expect(hush).not.toHaveBeenCalled();
    expect(scene['line']).toBe(record);
    expect(turn).not.toHaveBeenCalled();
    finish();
    await pending;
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
