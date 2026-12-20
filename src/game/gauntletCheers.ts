import type { StarterType } from './companions';
import { gauntletCrown, STAGE_LENGTH } from './gauntlet';

// Short, complete phrases from each companion's own recorded performances.
export const GAUNTLET_LINES = {
  n: {
    cheers: ['A fine leap forward.', 'Hop to it!', 'Not bad for a few hops.', 'Let us leap a little farther.'],
    record: 'That calls for a victory hop.',
    end: 'You can always look again.',
  },
  b: {
    cheers: ['An idea understood.', 'Shall we test it again?', 'A good plan survives the reply.'],
    record: 'Well observed.',
    end: 'Keep what you learned.',
  },
  r: {
    cheers: ['Good work.', 'Keep that steady pace.', 'One sound step.'],
    record: 'Well played.',
    end: 'One board at a time.',
  },
};

/** At most one cheer per solve. The first ever run sets the mark to beat. */
export function gauntletCheer(companion: StarterType, streak: number, previousBest: number, last = '', random = Math.random) {
  const lines = GAUNTLET_LINES[companion];
  if (gauntletCrown(streak, previousBest).justWon) return lines.record;
  if (streak < 1 || (streak !== 3 && streak % STAGE_LENGTH !== 0)) return null;
  const choices = lines.cheers.filter(line => line !== last);
  return choices[Math.floor(random() * choices.length)];
}
