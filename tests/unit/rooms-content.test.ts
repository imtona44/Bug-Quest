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
    it('sets room to the file slug on every <Question>', () => {
      expect(rooms.length).toBe(tags.length);
      expect(rooms.every((r) => r === slug)).toBe(true);
    });
  });
});
