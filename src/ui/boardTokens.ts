import type { PieceSymbol } from 'chess.js';
import type Phaser from 'phaser';
import type { Faction } from './speaker';

export const PIECE_FILE: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

type Cache = Pick<Phaser.Textures.TextureManager, 'exists' | 'addImage'>;

function missingTokens(textures: Cache, set: 'ally' | Faction) {
  const files = [];
  for (const piece of Object.values(PIECE_FILE)) for (const c of ['w', 'b']) {
    const key = `token-${piece}-${set}-${c}`;
    if (!textures.exists(key)) files.push({ key, url: `${import.meta.env.BASE_URL}sprites/${key}.webp` });
  }
  return files;
}

/** Lessons can wait for the scene's normal preload. */
export function queueTokens(load: Phaser.Loader.LoaderPlugin, textures: Cache, set: 'ally' | Faction) {
  for (const { key, url } of missingTokens(textures, set)) load.image(key, url);
}

/** The Gauntlet fetches one opponent ahead during play. Phaser's loader can still
 * insert a texture after shutdown. Decode separately so only a live scene can
 * commit the batch, even if a player immediately leaves and comes back. */
export async function loadTokensWhilePlaying(textures: Cache, set: Faction, active: () => boolean) {
  const images = await Promise.all(missingTokens(textures, set).map(async ({ key, url }) => {
    const image = new Image();
    image.src = url;
    try { await image.decode(); }
    catch { return null; } // The board draws a classic glyph for any missing token.
    return { key, image };
  }));
  if (!active()) return false;
  let changed = false;
  for (const file of images) {
    if (!file || textures.exists(file.key)) continue;
    textures.addImage(file.key, file.image);
    changed = true;
  }
  return changed;
}
