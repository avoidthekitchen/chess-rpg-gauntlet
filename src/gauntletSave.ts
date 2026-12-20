import { previewRegion } from './journeyPreview';
import { store } from './store';

// Never import campaign, pilot, journey or production scores into a preview.
export const GAUNTLET_KEY = previewRegion ? 'pawnshire-preview-gauntlet-best-v1:' + previewRegion
  : import.meta.env.MODE === 'staging' ? 'pawnshire-staging-gauntlet-best-v1' : 'pawnshire-gauntlet-best-v1';

function savedBest() {
  const raw = store.get(GAUNTLET_KEY);
  return raw && /^\d+$/.test(raw) && Number.isSafeInteger(Number(raw)) ? Number(raw) : 0;
}

/** Even with blocked storage, Play again and the title remember this tab's best. */
export class GauntletBest {
  private session = 0;

  get score() { return Math.max(this.session, savedBest()); }
  get temporary() { return this.session > savedBest(); }

  record(streak: number) {
    if (!Number.isSafeInteger(streak) || streak <= this.score) return;
    this.session = streak;
    store.set(GAUNTLET_KEY, String(streak));
  }
}

export const gauntletBest = new GauntletBest();

/** How many opponent crests the title screen has already revealed, so each new one pops once. */
export const GAUNTLET_CRESTS_KEY = GAUNTLET_KEY.replace('-best-', '-crests-');

export const gauntletCrests = {
  get shown() {
    const raw = store.get(GAUNTLET_CRESTS_KEY);
    return raw && /^[1-6]$/.test(raw) ? Number(raw) : 0;
  },
  /** Remembers the count. When storage is blocked the reveal simply plays again next time. */
  show(count: number) {
    if (Number.isInteger(count) && count > this.shown && count <= 6) store.set(GAUNTLET_CRESTS_KEY, String(count));
  },
};
