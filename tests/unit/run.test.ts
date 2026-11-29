import { describe, expect, it } from 'vitest';
import {
  HEARTS,
  RUN_SIZE,
  answer,
  drawRun,
  next,
  reveal,
  runStars,
  startRun,
  type BankQuestion,
  type RunState,
} from '../../src/lib/run';

const bank: BankQuestion[] = Array.from({ length: 10 }, (_, i) => ({
  id: `q${i}`,
  prompt: `Prompt ${i}`,
  answer: [`a${i}`, `alt${i}`],
  hint: 'h',
}));
const right = (s: RunState) => (s.questions[s.index].answer as string[])[0];

describe('drawRun', () => {
  it('draws RUN_SIZE different questions from the bank', () => {
    const run = drawRun(bank);
    expect(run).toHaveLength(RUN_SIZE);
    expect(new Set(run.map((q) => q.id)).size).toBe(RUN_SIZE);
    expect(run.every((q) => bank.includes(q))).toBe(true);
  });
  it('draws the whole bank when it is smaller than a run', () => {
    expect(drawRun(bank.slice(0, 3))).toHaveLength(3);
  });
  it('puts at least 3 new questions in every retake', () => {
    for (let i = 0; i < 200; i++) {
      const last = drawRun(bank).map((q) => q.id);
      const fresh = drawRun(bank, last).filter((q) => !last.includes(q.id));
      expect(fresh.length).toBeGreaterThanOrEqual(3);
    }
  });
  it('still draws a full run when every question was in the last run', () => {
    const small = bank.slice(0, 4);
    expect(drawRun(small, small.map((q) => q.id))).toHaveLength(4);
  });
});

describe('an empty bank', () => {
  it('ignores answers instead of crashing', () => {
    expect(answer(startRun([]), 'x', false).outcome).toBe('ignored');
  });
});

describe('a run', () => {
  it('starts on the first question with full hearts', () => {
    const s = startRun(bank);
    expect(s).toMatchObject({ index: 0, hearts: HEARTS, phase: 'asking', right: 0, xp: 0 });
  });

  it('scores a right answer, with XP only the first time', () => {
    const s = startRun(bank);
    const first = answer(s, right(s), false);
    expect(first.outcome).toBe('right');
    expect(first.state).toMatchObject({ phase: 'correct', right: 1, xp: 100, hearts: 3 });
    expect(answer(s, right(s), true).state.xp).toBe(0);
  });

  it('accepts any listed spelling, ignoring case and spaces', () => {
    const s = startRun(bank);
    const alt = (s.questions[0].answer as string[])[1];
    expect(answer(s, `  ${alt.toUpperCase()} `, false).outcome).toBe('right');
  });

  it('takes a heart for a wrong answer and reveals it (one try per question)', () => {
    const s = startRun(bank);
    const { state, outcome } = answer(s, 'nope', false);
    expect(outcome).toBe('wrong');
    expect(state).toMatchObject({ phase: 'revealed', index: 0, hearts: 2, right: 0 });
    expect(answer(state, (s.questions[0].answer as string[])[0], false).outcome).toBe('ignored');
  });

  it('ends the run on the third miss, one question each', () => {
    let s = startRun(bank);
    s = next(answer(s, 'x', false).state);
    s = next(answer(s, 'x', false).state);
    s = answer(s, 'x', false).state;
    expect(s).toMatchObject({ phase: 'over', hearts: 0, index: 2 });
    expect(runStars(s)).toBe(0);
  });

  it('takes a heart for a reveal and marks the question missed', () => {
    const s = reveal(startRun(bank));
    expect(s).toMatchObject({ phase: 'revealed', hearts: 2, right: 0 });
  });

  it('ends the run when a reveal spends the last heart', () => {
    let s = startRun(bank);
    s = next(answer(s, 'x', false).state);
    s = next(answer(s, 'x', false).state);
    expect(reveal(s).phase).toBe('over');
  });

  it('moves on after a right answer or a reveal, and clears after the last question', () => {
    let s = startRun(bank);
    s = next(answer(s, right(s), false).state);
    expect(s).toMatchObject({ phase: 'asking', index: 1 });
    s = next(reveal(s));
    expect(s).toMatchObject({ phase: 'asking', index: 2, hearts: 2 });
    while (s.phase === 'asking') s = next(answer(s, right(s), false).state);
    expect(s.phase).toBe('clear');
    expect(runStars(s)).toBe(2);
    expect(s.right).toBe(RUN_SIZE - 1);
  });

  it('gives 3 stars for a clear with no hearts lost', () => {
    let s = startRun(bank);
    while (s.phase === 'asking') s = next(answer(s, right(s), false).state);
    expect(runStars(s)).toBe(3);
  });

  it('ignores answers, reveals and skips outside their phase (tamper-proof)', () => {
    const revealed = reveal(startRun(bank));
    const tampered = answer(revealed, (revealed.questions[0].answer as string[])[0], false);
    expect(tampered.outcome).toBe('ignored');
    expect(tampered.state).toBe(revealed);
    expect(reveal(revealed)).toBe(revealed);

    const asking = startRun(bank);
    expect(next(asking)).toBe(asking);

    let over = startRun(bank);
    for (let i = 0; i < 3; i++) over = next(answer(over, 'x', false).state);
    expect(answer(over, right(over), false).outcome).toBe('ignored');
    expect(reveal(over)).toBe(over);
    expect(next(over)).toBe(over);
  });
});
