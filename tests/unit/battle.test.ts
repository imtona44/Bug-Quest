import { describe, expect, it } from 'vitest';
import { RUN_SIZE, HEARTS } from '../../src/lib/run';
import { advance, battleStars, choose, current, endSwap, retakeIds, startBattle, useFifty, useHeal, useSwap, type Battle } from '../../src/lib/battle';
import type { OptionIndex, Question } from '../../src/lib/questions';

const bank: Question[] = Array.from({ length: 10 }, (_, i) => ({
  id: `q${i}`, prompt: `P${i}`, options: [`r${i}`, `w${i}a`, `w${i}b`, `w${i}c`], correct: 0, explain: `because ${i}`,
}));
// A seeded generator so shuffles are repeatable.
const seeded = (seed = 1) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const wrongOf = (s: Battle): OptionIndex => ([0, 1, 2, 3] as OptionIndex[]).find((i) => i !== current(s).correct && !s.removed.includes(i))!;

describe('startBattle', () => {
  it('draws RUN_SIZE questions, full hearts, no hits, and keeps the rest as the swap pool', () => {
    const s = startBattle(bank, [], seeded());
    expect(s.questions).toHaveLength(RUN_SIZE);
    expect(s.hearts).toBe(HEARTS);
    expect(s.hits).toBe(0);
    expect(s.phase).toBe('asking');
    expect(s.pool).toHaveLength(10 - RUN_SIZE);
    expect(s.pool.some((q) => s.questions.includes(q))).toBe(false);
    expect([...s.order].sort()).toEqual([0, 1, 2, 3]);
  });
});

describe('retakeIds', () => {
  it('lists the fight questions plus every question a Swap skipped, once each', () => {
    let s = startBattle(bank, [], seeded());
    const first = current(s);
    s = useSwap(s, seeded(3));
    expect(s.skipped).toBe(first);
    const ids = retakeIds(s, [first.id]);
    expect(ids).toContain(first.id);
    for (const q of s.questions) expect(ids).toContain(q.id);
    expect(ids).toHaveLength(new Set(ids).size);
    expect(ids).toHaveLength(RUN_SIZE + 1);
  });
  it('without a swap it is just the fight questions', () => {
    const s = startBattle(bank, [], seeded());
    expect(retakeIds(s, [])).toEqual(s.questions.map((q) => q.id));
  });
});

describe('choose', () => {
  it('a right answer moves to correct and counts it', () => {
    const s = startBattle(bank, [], seeded());
    const { state, outcome } = choose(s, current(s).correct, false);
    expect(outcome).toBe('right');
    expect(state.phase).toBe('correct');
    expect(state.right).toBe(1);
    expect(state.xp).toBe(100);
  });
  it('gives no XP for a question solved before', () => {
    const s = startBattle(bank, [], seeded());
    expect(choose(s, current(s).correct, true).state.xp).toBe(0);
  });
  it('a wrong answer costs a heart, adds a hit and reveals', () => {
    const s = startBattle(bank, [], seeded());
    const { state, outcome } = choose(s, wrongOf(s), false);
    expect(outcome).toBe('wrong');
    expect(state.hearts).toBe(HEARTS - 1);
    expect(state.hits).toBe(1);
    expect(state.phase).toBe('revealed');
  });
  it('the third wrong answer ends the fight', () => {
    let s = startBattle(bank, [], seeded());
    for (let i = 0; i < 3; i++) {
      s = choose(s, wrongOf(s), false).state;
      if (s.phase === 'revealed') s = advance(s, seeded(i + 2));
    }
    expect(s.phase).toBe('over');
    expect(battleStars(s)).toBe(0);
  });
  it('ignores answers outside asking and options removed by 50/50', () => {
    const s = startBattle(bank, [], seeded());
    const done = choose(s, current(s).correct, false).state;
    expect(choose(done, 0, false)).toEqual({ state: done, outcome: 'ignored' });
    const f = useFifty(s, seeded(3));
    expect(choose(f, f.removed[0], false)).toEqual({ state: f, outcome: 'ignored' });
  });
});

describe('illegal calls leave the state unchanged', () => {
  const asking = startBattle(bank, [], seeded());
  const states: Record<string, Battle> = {
    correct: choose(asking, current(asking).correct, false).state,
    revealed: choose(asking, wrongOf(asking), false).state,
    swapping: useSwap(asking, seeded(7)),
    over: { ...asking, phase: 'over', hearts: 0 },
    clear: { ...asking, phase: 'clear' },
  };
  for (const [name, s] of Object.entries(states)) {
    it(`useFifty, useSwap and useHeal do nothing in ${name}`, () => {
      expect(s.phase).toBe(name);
      const hurt = { ...s, hearts: 1 };
      expect(useFifty(s)).toBe(s);
      expect(useSwap(s)).toBe(s);
      expect(useHeal(hurt)).toBe(hurt);
    });
  }
  it('advance does nothing while asking, swapping or clear', () => {
    for (const name of ['swapping', 'clear'] as const) expect(advance(states[name])).toBe(states[name]);
    expect(advance(asking)).toBe(asking);
  });
  it('endSwap does nothing outside swapping', () => {
    for (const s of [asking, ...Object.values(states).filter((x) => x.phase !== 'swapping')]) expect(endSwap(s)).toBe(s);
  });
  it('choose ignores option 4 and any answer with no hearts', () => {
    expect(choose(asking, 4 as OptionIndex, false)).toEqual({ state: asking, outcome: 'ignored' });
    const dead = { ...asking, hearts: 0 };
    expect(choose(dead, current(dead).correct, false)).toEqual({ state: dead, outcome: 'ignored' });
  });
});

describe('items', () => {
  it('50/50 removes two wrong options once per question', () => {
    const s = startBattle(bank, [], seeded());
    const f = useFifty(s, seeded(5));
    expect(f.removed).toHaveLength(2);
    expect(f.removed).not.toContain(current(f).correct);
    expect(f.itemUsed).toBe(true);
    expect(useFifty(f, seeded(6))).toBe(f);
    expect(useHeal({ ...f, hearts: 1 })).toEqual({ ...f, hearts: 1 }); // one item per question
  });
  it('Heal adds a heart up to 3 and never undoes a hit', () => {
    let s = startBattle(bank, [], seeded());
    s = advance(choose(s, wrongOf(s), false).state, seeded(2));
    const h = useHeal(s);
    expect(h.hearts).toBe(HEARTS);
    expect(h.hits).toBe(1);
    expect(useHeal(startBattle(bank, [], seeded()))).toEqual(startBattle(bank, [], seeded())); // already full
  });
  it('Swap replaces the question from the pool and flashes the old one', () => {
    const s = startBattle(bank, [], seeded());
    const old = current(s);
    const w = useSwap(s, seeded(7));
    expect(w.phase).toBe('swapping');
    expect(w.skipped).toBe(old);
    expect(current(w)).not.toBe(old);
    expect(w.pool).not.toContain(current(w));
    expect(w.pool).toContain(old); // the skipped question goes back into the pool
    expect(choose(w, current(w).correct, false).outcome).toBe('ignored'); // no answers during the flash
    const back = endSwap(w);
    expect(back.phase).toBe('asking');
    expect(back.skipped).toBeNull();
    expect(back.itemUsed).toBe(true);
    expect(useSwap({ ...s, pool: [] }, seeded())).toEqual({ ...s, pool: [] });
  });
  it('advance resets the item lock, 50/50 removals and the option order', () => {
    let s = useFifty(startBattle(bank, [], seeded()), seeded(4));
    const before = s.order;
    s = advance(choose(s, current(s).correct, false).state, seeded(9));
    expect([...s.order].sort()).toEqual([0, 1, 2, 3]);
    expect(s.order).not.toEqual(before);
    expect(s.itemUsed).toBe(false);
    expect(s.removed).toEqual([]);
    expect(s.index).toBe(1);
  });
});

describe('battleStars', () => {
  const win = (hits: number): Battle => ({ ...startBattle(bank, [], seeded()), phase: 'clear', hits });
  it('is 3 minus hits on a win, floored at 0', () => {
    expect(battleStars(win(0))).toBe(3);
    expect(battleStars(win(1))).toBe(2);
    expect(battleStars(win(2))).toBe(1);
    expect(battleStars(win(3))).toBe(0);
  });
  it('a full win of five right answers', () => {
    let s = startBattle(bank, [], seeded());
    for (let i = 0; i < RUN_SIZE; i++) s = advance(choose(s, current(s).correct, false).state, seeded(i + 10));
    expect(s.phase).toBe('clear');
    expect(battleStars(s)).toBe(3);
  });
});
