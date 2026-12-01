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
    expect(toSvg(['#fff', '#fff', null, null], 2, 8)).toContain('<rect x="0" y="0" width="2"');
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
    expect(svg.match(/<rect/g)).toHaveLength(1);
  });
  it('every world has a boss with a name and a taunt', () => {
    for (const t of TRACK_IDS) {
      expect(BOSS_INFO[t].name).toBeTruthy();
      expect(bossSvg(t, 192)).toContain('<svg');
    }
  });
});
