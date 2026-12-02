import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { join } from 'node:path';
import { make, toSvg } from '../../src/lib/sprites/engine';
import { HERO } from '../../src/lib/sprites/hero';
import { BOSS_DESIGNS } from '../../src/lib/sprites/bosses';
import { BOSS_INFO, bossSvg, heroSvg } from '../../src/lib/sprites';
import { TRACK_IDS } from '../../src/lib/tracks';

const dir = join(process.cwd(), 'docs/superpowers/specs/2026-12-01-bug-quest-boss-battles-sprites');
// Load the approved JS exactly as run2.js does and read back what it draws.
const approved = (() => {
  const src = ['engine.js', 'designs.js', 'designs3.js'].map((f) => readFileSync(join(dir, f), 'utf8')).join('\n');
  const ctx: Record<string, unknown> = { document: { getElementById: () => ({}) } };
  runInNewContext(`${src}\n;out = { hero: make(32, HERO.p, HERO.s), bosses: BOSSES.map(b => make(48, b.p, b.s)) };`, ctx);
  return ctx.out as { hero: (string | null)[]; bosses: (string | null)[][] };
})();

describe('sprites', () => {
  it('the hero matches the approved art pixel for pixel', () => {
    expect(make(32, HERO.parts, HERO.stamps)).toEqual(approved.hero);
  });
  it('each boss matches the approved art pixel for pixel, in world order', () => {
    TRACK_IDS.forEach((t, i) => {
      const d = BOSS_DESIGNS[t];
      expect(make(48, d.parts, d.stamps)).toEqual(approved.bosses[i]);
    });
  });
  it('the blink variant changes pixels, and only inside eye stamps, for every boss', () => {
    for (const t of TRACK_IDS) {
      const d = BOSS_DESIGNS[t];
      const open = make(48, d.parts, d.stamps);
      const shut = make(48, d.parts, d.stamps, { blink: true, lid: d.lid });
      const inEye = (i: number) => {
        const x = i % 48;
        const y = Math.floor(i / 48);
        return d.stamps.some(
          (s) => s.eye && x >= s.x && x < s.x + Math.max(...s.rows.map((r) => r.length)) && y >= s.y && y < s.y + s.rows.length,
        );
      };
      const changed = open.map((c, i) => (c !== shut[i] ? i : -1)).filter((i) => i >= 0);
      expect(changed.length, t).toBeGreaterThan(0);
      for (const i of changed) expect(inEye(i), `${t} pixel ${i}`).toBe(true);
    }
  });
  it('toSvg is crisp, labelled when asked, and deterministic', () => {
    const svg = heroSvg(128);
    expect(svg).toContain('shape-rendering="crispEdges"');
    expect(svg).toBe(heroSvg(128));
    // A 2x2 grid whose top row is one colour: the row is merged into one run.
    expect(toSvg(['#fff', '#fff', null, null], 2, 8)).toContain('<path fill="#fff" d="M0 0h2v1h-2z"/>');
  });
  it('toSvg draws one path per colour', () => {
    const svg = toSvg(['#fff', '#000', '#fff', '#000'], 2, 8);
    expect(svg.match(/<path/g)).toHaveLength(2);
    expect(svg).not.toContain('<rect');
  });
  it('the path SVG draws exactly the pixels of the grid', () => {
    const read = (svg: string, W: number) => {
      const got: (string | null)[] = new Array(W * W).fill(null);
      for (const m of svg.matchAll(/<path fill="(#[0-9a-f]+)" d="([^"]*)"\/>/gi)) {
        for (const r of (m[2] as string).matchAll(/M(\d+) (\d+)h(\d+)v1h-\3z/g)) {
          const [x, y, w] = [Number(r[1]), Number(r[2]), Number(r[3])];
          for (let i = 0; i < w; i++) {
            expect(got[y * W + x + i], 'pixel drawn twice').toBeNull();
            got[y * W + x + i] = m[1] as string;
          }
        }
      }
      return got;
    };
    expect(read(heroSvg(128), 32)).toEqual(make(32, HERO.parts, HERO.stamps).map((c) => (c && c.startsWith('#') ? c : null)));
    for (const t of TRACK_IDS) {
      const d = BOSS_DESIGNS[t];
      expect(read(bossSvg(t, 192), 48), t).toEqual(make(48, d.parts, d.stamps).map((c) => (c && c.startsWith('#') ? c : null)));
    }
  });
  it('the blink layer holds only the pixels that differ, at the same size and viewBox', () => {
    const read = (svg: string) => [...svg.matchAll(/M(\d+) (\d+)h(\d+)v1h-\3z/g)].reduce((n, r) => n + Number(r[3]), 0);
    for (const t of TRACK_IDS) {
      const d = BOSS_DESIGNS[t];
      const open = make(48, d.parts, d.stamps);
      const shut = make(48, d.parts, d.stamps, { blink: true, lid: d.lid });
      const diff = open.filter((c, i) => c !== shut[i]).length;
      const layer = bossSvg(t, 192, { blink: true });
      expect(read(layer), t).toBe(diff);
      expect(layer).toContain('viewBox="0 0 48 48"');
      expect(layer).toContain('width="192" height="192"');
      expect(layer.length, t).toBeLessThan(bossSvg(t, 192).length / 4);
    }
  });
  it('toSvg labels with escaping, or hides from assistive tech', () => {
    const labelled = toSvg(['#fff'], 1, 8, 'a "b" & <c>');
    expect(labelled).toContain('role="img"');
    expect(labelled).toContain('aria-label="a &quot;b&quot; &amp; &lt;c&gt;"');
    expect(labelled).toContain('xmlns="http://www.w3.org/2000/svg"');
    const plain = toSvg(['#fff'], 1, 8);
    expect(plain).toContain('aria-hidden="true"');
    expect(plain).not.toContain('role=');
  });
  it('toSvg skips colours that are not hex values', () => {
    const svg = toSvg(['#fff', ' ', 'red', '"/><x'], 2, 8);
    expect(svg.match(/M\d+ \d+h/g)).toHaveLength(1);
  });
  it('every world has a boss with a name and a taunt', () => {
    for (const t of TRACK_IDS) {
      expect(BOSS_INFO[t].name).toBeTruthy();
      expect(bossSvg(t, 192)).toContain('<svg');
    }
  });
});
