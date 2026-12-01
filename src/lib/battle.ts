import { HEARTS, drawRun, shuffle } from './run';
import { XP_PER_ANSWER, type Stars } from './score';
import type { OptionIndex, Question } from './questions';

export type Phase = 'asking' | 'swapping' | 'correct' | 'revealed' | 'clear' | 'over';
export interface Battle {
  questions: Question[];
  index: number;
  hearts: number;
  /** Wrong answers taken this fight. A Heal never lowers it. */
  hits: number;
  right: number;
  xp: number;
  phase: Phase;
  /** Display order: order[slot] is the option index shown in that slot. */
  order: OptionIndex[];
  /** Option indexes struck out by 50/50 on this question. */
  removed: OptionIndex[];
  /** One item per question. */
  itemUsed: boolean;
  /** Bank questions not in this fight, for Swap. */
  pool: Question[];
  /** The question Swap just replaced, shown during 'swapping'. */
  skipped: Question | null;
}
const ALL: OptionIndex[] = [0, 1, 2, 3];
const fresh = (rand: () => number) => shuffle(ALL, rand);

export const current = (s: Battle): Question => s.questions[Math.min(s.index, s.questions.length - 1)];

/** Ids of every question shown in a fight, for a retake: the fight's questions plus each one a Swap skipped. */
export function retakeIds(s: Pick<Battle, 'questions'>, skippedIds: readonly string[]): string[] {
  return [...new Set([...s.questions.map((q) => q.id), ...skippedIds])];
}

export function startBattle(bank: readonly Question[], lastIds: readonly string[] = [], rand: () => number = Math.random): Battle {
  const questions = drawRun(bank, lastIds, rand);
  return {
    questions, index: 0, hearts: HEARTS, hits: 0, right: 0, xp: 0, phase: 'asking',
    order: fresh(rand), removed: [], itemUsed: false, pool: bank.filter((q) => !questions.includes(q)), skipped: null,
  };
}

export function choose(s: Battle, option: OptionIndex, alreadySolved: boolean): { state: Battle; outcome: 'right' | 'wrong' | 'ignored' } {
  if (s.phase !== 'asking' || s.hearts <= 0 || s.removed.includes(option) || !ALL.includes(option)) return { state: s, outcome: 'ignored' };
  if (option === current(s).correct) {
    return { state: { ...s, phase: 'correct', right: s.right + 1, xp: s.xp + (alreadySolved ? 0 : XP_PER_ANSWER) }, outcome: 'right' };
  }
  const hearts = s.hearts - 1;
  return { state: { ...s, hearts, hits: s.hits + 1, phase: hearts === 0 ? 'over' : 'revealed' }, outcome: 'wrong' };
}

const canItem = (s: Battle) => s.phase === 'asking' && !s.itemUsed;

export function useFifty(s: Battle, rand: () => number = Math.random): Battle {
  if (!canItem(s)) return s;
  const wrong = shuffle(ALL.filter((i) => i !== current(s).correct), rand).slice(0, 2);
  return { ...s, removed: wrong, itemUsed: true };
}

export function useSwap(s: Battle, rand: () => number = Math.random): Battle {
  if (!canItem(s) || s.pool.length === 0) return s;
  const pick = s.pool[Math.floor(rand() * s.pool.length)];
  const old = current(s);
  const questions = s.questions.map((q, i) => (i === s.index ? pick : q));
  return { ...s, questions, pool: [...s.pool.filter((q) => q !== pick), old], order: fresh(rand), removed: [], itemUsed: true, phase: 'swapping', skipped: old };
}

export function endSwap(s: Battle): Battle {
  return s.phase === 'swapping' ? { ...s, phase: 'asking', skipped: null } : s;
}

export function useHeal(s: Battle): Battle {
  if (!canItem(s) || s.hearts >= HEARTS) return s;
  return { ...s, hearts: s.hearts + 1, itemUsed: true };
}

export function advance(s: Battle, rand: () => number = Math.random): Battle {
  if (s.phase !== 'correct' && s.phase !== 'revealed') return s;
  const index = s.index + 1;
  const reset = { order: fresh(rand), removed: [] as OptionIndex[], itemUsed: false };
  return index >= s.questions.length ? { ...s, ...reset, index, phase: 'clear' } : { ...s, ...reset, index, phase: 'asking' };
}

export function battleStars(s: Battle): Stars {
  return s.phase === 'clear' ? (Math.max(0, 3 - s.hits) as Stars) : 0;
}
