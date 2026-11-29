import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const dir = join(process.cwd(), 'src/content/rooms');
const quizDir = join(process.cwd(), 'src/content/quizzes');
const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.mdx')) : [];

describe('room content', () => {
  it('has at least one room', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  describe.each(files)('%s', (file) => {
    const src = readFileSync(join(dir, file), 'utf8');
    const quizPath = join(quizDir, file);
    const quiz = existsSync(quizPath) ? readFileSync(quizPath, 'utf8') : '';
    const slug = file.replace(/\.mdx$/, '').replace(/^\d+-/, '');
    const tags = quiz.match(/<Question\b/g) ?? [];
    const ids = [...quiz.matchAll(/<Question\b[^>]*?\bid="([^"]+)"/gs)].map((m) => m[1]);
    const rooms = [...quiz.matchAll(/<Question\b[^>]*?\broom="([^"]+)"/gs)].map((m) => m[1]);
    const declared = Number(/^questions:\s*(\d+)\s*$/m.exec(src)?.[1]);

    it('has a quiz file with the same name', () => expect(existsSync(quizPath)).toBe(true));
    it('keeps every question out of the chapter room', () => expect(src).not.toMatch(/<Question\b/));
    it('has no <Task> wrapper in the quiz file', () => expect(quiz).not.toMatch(/<Task\b/));
    it('gives every <Question> an id', () => expect(ids.length).toBe(tags.length));
    it('uses unique question ids', () => expect(new Set(ids).size).toBe(ids.length));
    it('declares the right question count in frontmatter', () => {
      expect(tags.length).toBeGreaterThan(0);
      expect(declared).toBe(tags.length);
    });
    it('hydrates every <Question> with client:visible', () => {
      // id/room/client:visible come first on Question, so the directive appears before any '>' in a prop value.
      const hydrated = quiz.match(/<Question\b[^>]*?\bclient:visible\b/gs) ?? [];
      expect(hydrated.length).toBe(tags.length);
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
      const task1 = src.split(/<Task\b/)[1] ?? '';
      expect(task1).toContain('**Words to know**');
    });
    it('links to other rooms only through <RoomLink>', () => {
      expect(src + quiz).not.toMatch(/\]\(\/rooms\/|href="\/rooms\//);
    });
    it('has a "Test safely" bullet in Spot it / stop it', () => {
      const task4 = src.split(/<Task\b/)[4] ?? '';
      expect(task4).toContain('Test safely');
    });
    it('sets room to the file slug on every <Question>', () => {
      expect(rooms.length).toBe(tags.length);
      expect(rooms.every((r) => r === slug)).toBe(true);
    });
  });

  it('has no quiz file without a room', () => {
    const quizzes = existsSync(quizDir) ? readdirSync(quizDir).filter((f) => f.endsWith('.mdx')) : [];
    expect(quizzes.sort()).toEqual([...files].sort());
  });

  it('uses unique order values and slugs across rooms', () => {
    const orders = files.map((f) => /^order:\s*(\d+)\s*$/m.exec(readFileSync(join(dir, f), 'utf8'))?.[1]);
    expect(orders.every((o) => o !== undefined)).toBe(true);
    expect(new Set(orders).size).toBe(files.length);
    const slugs = files.map((f) => f.replace(/\.mdx$/, '').replace(/^\d+-/, ''));
    expect(new Set(slugs).size).toBe(files.length);
  });
});
