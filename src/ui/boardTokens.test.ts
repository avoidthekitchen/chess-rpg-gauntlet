import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadTokensWhilePlaying } from './boardTokens';

function tokenCache() {
  const keys = new Set<string>();
  const cache = {
    exists: (key: string) => keys.has(key),
    addImage: vi.fn((key: string) => { keys.add(key); return null; }),
  };
  return { cache, keys };
}

describe('Gauntlet background art', () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it('discards a batch if the player left while its images were decoding', async () => {
    const { cache } = tokenCache();
    vi.stubGlobal('Image', class { async decode() {} });
    let active = true;
    const loading = loadTokensWhilePlaying(cache, 'bandit', () => active);
    active = false;
    expect(await loading).toBe(false);
    expect(cache.addImage).not.toHaveBeenCalled();
  });

  it('keeps a missing piece playable with the glyph fallback and never registers a texture twice', async () => {
    const { cache, keys } = tokenCache();
    const requested: string[] = [];
    vi.stubGlobal('Image', class {
      src = '';
      async decode() {
        requested.push(this.src);
        if (this.src.endsWith('token-queen-bandit-w.webp')) throw new Error('Missing art');
      }
    });
    keys.add('token-pawn-bandit-w');
    const loading = loadTokensWhilePlaying(cache, 'bandit', () => true);
    keys.add('token-rook-bandit-b');
    expect(await loading).toBe(true);
    expect(requested).toHaveLength(11);
    expect(cache.addImage).toHaveBeenCalledTimes(9);
    expect(keys.size).toBe(11);
    expect(keys.has('token-queen-bandit-w')).toBe(false);
    expect(keys.has('token-queen-bandit-b')).toBe(true);
    expect(await loadTokensWhilePlaying(cache, 'bandit', () => true)).toBe(false);
    expect(requested).toHaveLength(12);
  });
});
