import { isCorrect } from './answers';
import { XP_PER_ANSWER, type Stars } from './score';

export const RUN_SIZE = 5;
export const HEARTS = 3;
/** A retake has at least this many questions that weren't in the last run (when the bank allows). */
export const NEW_PER_RETAKE = 3;

export interface BankQuestion {
  id: string;
  prompt: string;
  answer: string | string[];
  hint: string;
}

/** asking: waiting for an answer · correct / revealed: between questions · clear / over: the run has ended. */
export type Phase = 'asking' | 'correct' | 'revealed' | 'clear' | 'over';

export interface RunState {
  questions: BankQuestion[];
  index: number;
  hearts: number;
  phase: Phase;
  /** Questions answered right this run. */
  right: number;
  /** XP earned this run (first-ever correct answers only). */
  xp: number;
}

export function shuffle<T>(items: readonly T[], rand: () => number = Math.random): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Pick a run's questions: up to NEW_PER_RETAKE not seen last run, the rest from anything left, in random order. */
export function drawRun<T extends { id: string }>(
  bank: readonly T[],
  lastIds: readonly string[] = [],
  rand: () => number = Math.random,
): T[] {
  const size = Math.min(RUN_SIZE, bank.length);
  const fresh = shuffle(
    bank.filter((q) => !lastIds.includes(q.id)),
    rand,
  ).slice(0, Math.min(NEW_PER_RETAKE, size));
  const rest = shuffle(
    bank.filter((q) => !fresh.includes(q)),
    rand,
  ).slice(0, size - fresh.length);
  return shuffle([...fresh, ...rest], rand);
}

export function startRun(
  bank: readonly BankQuestion[],
  lastIds: readonly string[] = [],
  rand: () => number = Math.random,
): RunState {
  return { questions: drawRun(bank, lastIds, rand), index: 0, hearts: HEARTS, phase: 'asking', right: 0, xp: 0 };
}

/** Check an answer to the current question. Anything outside the 'asking' phase is ignored (tamper-proof). */
export function answer(
  s: RunState,
  input: string,
  alreadySolved: boolean,
): { state: RunState; outcome: 'right' | 'wrong' | 'ignored' } {
  if (s.phase !== 'asking' || s.hearts <= 0) return { state: s, outcome: 'ignored' };
  const q = s.questions[s.index];
  if (!q) return { state: s, outcome: 'ignored' };
  if (isCorrect(input, q.answer)) {
    return {
      state: { ...s, phase: 'correct', right: s.right + 1, xp: s.xp + (alreadySolved ? 0 : XP_PER_ANSWER) },
      outcome: 'right',
    };
  }
  // One try per question: a wrong answer costs a heart and shows the answer, like Reveal.
  const hearts = s.hearts - 1;
  return { state: { ...s, hearts, phase: hearts === 0 ? 'over' : 'revealed' }, outcome: 'wrong' };
}

/** Give up on the current question: costs a heart, and the question is missed (same as a wrong answer). */
export function reveal(s: RunState): RunState {
  if (s.phase !== 'asking' || s.hearts <= 0) return s;
  const hearts = s.hearts - 1;
  return { ...s, hearts, phase: hearts === 0 ? 'over' : 'revealed' };
}

/** Move past a finished question; after the last one the run is clear. */
export function next(s: RunState): RunState {
  if (s.phase !== 'correct' && s.phase !== 'revealed') return s;
  const index = s.index + 1;
  return index >= s.questions.length ? { ...s, index, phase: 'clear' } : { ...s, index, phase: 'asking' };
}

/** Stars for a finished run: hearts left on a clear, 0 otherwise. */
export function runStars(s: RunState): Stars {
  return s.phase === 'clear' ? (Math.max(0, Math.min(3, s.hearts)) as Stars) : 0;
}
