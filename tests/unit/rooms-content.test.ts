import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isCorrect } from '../../src/lib/answers';
import { LEGACY_IDS } from '../../src/lib/legacy';

interface LegacyBankQ {
  id: string;
  prompt: string;
  answer: string | string[];
  hint: string;
}
interface NewBankQ {
  id: string;
  prompt: string;
  options: string[];
  correct: number;
  explain: string;
}
type BankQ = LegacyBankQ | NewBankQ;

const dir = join(process.cwd(), 'src/content/rooms');
const quizDir = join(process.cwd(), 'src/content/quizzes');
const files = readdirSync(dir).filter((f) => f.endsWith('.mdx'));
const slugOf = (f: string) => f.replace(/\.mdx$/, '').replace(/^\d+-/, '');
const bankOf = (f: string): BankQ[] => {
  const p = join(quizDir, f.replace(/\.mdx$/, '.json'));
  return existsSync(p) ? (JSON.parse(readFileSync(p, 'utf8')).questions as BankQ[]) : [];
};
/** Every level's bank has exactly this many questions. */
const BANK_SIZE = 10;

describe('room content', () => {
  it('has at least one room', () => expect(files.length).toBeGreaterThan(0));

  describe.each(files)('%s', (file) => {
    const src = readFileSync(join(dir, file), 'utf8');
    const slug = slugOf(file);
    const bank = bankOf(file);

    it('has a bank of exactly 10 questions', () => expect(bank).toHaveLength(BANK_SIZE));
    it('keeps every question out of the chapter room', () => expect(src).not.toMatch(/<Question\b/));
    it('has no questions count left in frontmatter', () => expect(src).not.toMatch(/^questions:/m));
    it('gives every question an id and prompt, then a valid answer shape', () => {
      for (const q of bank) {
        expect(q.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
        expect(q.prompt.trim()).not.toBe('');
        if ('options' in q) {
          expect(q.options).toHaveLength(4);
          expect(new Set(q.options).size).toBe(4);
          expect(q.options.every((o) => o.trim() !== '')).toBe(true);
          expect([0, 1, 2, 3]).toContain(q.correct);
          expect(q.explain.length).toBeGreaterThanOrEqual(1);
          expect(q.explain.length).toBeLessThanOrEqual(200);
        } else {
          expect(q.hint.trim()).not.toBe('');
          const answers = Array.isArray(q.answer) ? q.answer : [q.answer];
          expect(answers.length).toBeGreaterThan(0);
          // Every accepted spelling must really be accepted by the checker.
          for (const a of answers) expect(isCorrect(a, q.answer)).toBe(true);
        }
      }
    });
    it('uses unique ids in the bank', () => expect(new Set(bank.map((q) => q.id)).size).toBe(bank.length));
    it('keeps every original question id', () => {
      // Only legacy-shape banks must keep old ids; rewritten banks use new ids (migrate() reads LEGACY_IDS itself).
      if (bank.some((q) => 'options' in q)) return;
      const ids = bank.map((q) => q.id);
      for (const id of LEGACY_IDS[slug] ?? []) expect(ids).toContain(id);
    });
    it('hydrates every <AttackFlow> with client:visible', () => {
      const islands = src.match(/<AttackFlow\b/g) ?? [];
      const hydrated = src.match(/<AttackFlow\b[^>]*?\bclient:visible\b/gs) ?? [];
      expect(islands.length).toBeGreaterThan(0);
      expect(hydrated.length).toBe(islands.length);
    });
    it('numbers the tasks 1 to 4', () => {
      const numbers = [...src.matchAll(/<Task\b[^>]*?\bn=\{(\d+)\}/gs)].map((m) => Number(m[1]));
      expect(numbers).toEqual([1, 2, 3, 4]);
    });
    it('keeps the four tasks in order', () => {
      const titles = [...src.matchAll(/<Task\b[^>]*?\btitle="([^"]+)"/gs)].map((m) => m[1]);
      expect(titles).toEqual(['The idea', 'Watch the attack', 'Real cases', 'Spot it / stop it']);
    });
    it('has a "Words to know" block in Task 1', () => {
      expect(src.split(/<Task\b/)[1] ?? '').toContain('**Words to know**');
    });
    it('links to other rooms only through <RoomLink>', () => {
      expect(src).not.toMatch(/\]\(\/rooms\/|href="\/rooms\//);
    });
    it('has a "Test safely" bullet in Spot it / stop it', () => {
      expect(src.split(/<Task\b/)[4] ?? '').toContain('Test safely');
    });
  });

  it('has exactly one bank per room', () => {
    const banks = readdirSync(quizDir).filter((f) => f.endsWith('.json'));
    expect(banks.sort()).toEqual(files.map((f) => f.replace(/\.mdx$/, '.json')).sort());
    expect(readdirSync(quizDir).filter((f) => f.endsWith('.mdx'))).toEqual([]);
  });
  it('uses question ids unique across the whole site', () => {
    const all = files.flatMap((f) => bankOf(f).map((q) => q.id));
    expect(new Set(all).size).toBe(all.length);
  });
  it('keeps every legacy level as a room', () => {
    expect(files.map(slugOf)).toEqual(expect.arrayContaining(Object.keys(LEGACY_IDS)));
  });
  it('uses unique order values and slugs across rooms', () => {
    const orders = files.map((f) => /^order:\s*(\d+)\s*$/m.exec(readFileSync(join(dir, f), 'utf8'))?.[1]);
    expect(orders.every((o) => o !== undefined)).toBe(true);
    expect(new Set(orders).size).toBe(files.length);
    expect(new Set(files.map(slugOf)).size).toBe(files.length);
  });
});
