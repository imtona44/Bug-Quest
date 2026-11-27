import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const dir = join(process.cwd(), 'src/content/rooms');
const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.mdx')) : [];

describe('room content', () => {
  it('has at least one room', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  describe.each(files)('%s', (file) => {
    const src = readFileSync(join(dir, file), 'utf8');
    const slug = file.replace(/\.mdx$/, '').replace(/^\d+-/, '');
    const tags = src.match(/<Question\b/g) ?? [];
    const ids = [...src.matchAll(/<Question\b[^>]*?\bid="([^"]+)"/gs)].map((m) => m[1]);
    const rooms = [...src.matchAll(/<Question\b[^>]*?\broom="([^"]+)"/gs)].map((m) => m[1]);
    const declared = Number(/^questions:\s*(\d+)\s*$/m.exec(src)?.[1]);

    it('gives every <Question> an id', () => expect(ids.length).toBe(tags.length));
    it('uses unique question ids', () => expect(new Set(ids).size).toBe(ids.length));
    it('declares the right question count in frontmatter', () => expect(declared).toBe(tags.length));
    it('hydrates every <Question> and <AttackFlow> with client:visible', () => {
      // id/room/client:visible come first on Question and client:visible first on AttackFlow,
      // so the directive always appears before any '>' inside a prop value.
      const islands = src.match(/<(?:Question|AttackFlow)\b/g) ?? [];
      const hydratedTags = src.match(/<(?:Question|AttackFlow)\b[^>]*?\bclient:visible\b/gs) ?? [];
      expect(islands.length).toBeGreaterThan(0);
      expect(hydratedTags.length).toBe(islands.length);
    });
    it('numbers the tasks 1 to 5', () => {
      const numbers = [...src.matchAll(/<Task\b[^>]*?\bn=\{(\d+)\}/gs)].map((m) => Number(m[1]));
      expect(numbers).toEqual([1, 2, 3, 4, 5]);
    });
    it('keeps the five tasks in order', () => {
      const titles = [...src.matchAll(/<Task\b[^>]*?\btitle="([^"]+)"/gs)].map((m) => m[1]);
      expect(titles).toEqual(['The idea', 'Watch the attack', 'Real cases', 'Spot it / stop it', 'Check yourself']);
    });
    it('has a "Words to know" block in Task 1', () => {
      const task1 = src.split(/<Task\b/)[1] ?? '';
      expect(task1).toContain('**Words to know**');
    });
    it('links to other rooms only through <RoomLink>', () => {
      expect(src).not.toMatch(/\]\(\/rooms\/|href="\/rooms\//);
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

  it('uses unique order values and slugs across rooms', () => {
    const orders = files.map((f) => /^order:\s*(\d+)\s*$/m.exec(readFileSync(join(dir, f), 'utf8'))?.[1]);
    expect(orders.every((o) => o !== undefined)).toBe(true);
    expect(new Set(orders).size).toBe(files.length);
    const slugs = files.map((f) => f.replace(/\.mdx$/, '').replace(/^\d+-/, ''));
    expect(new Set(slugs).size).toBe(files.length);
  });
});
