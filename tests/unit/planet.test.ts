import { describe, expect, it } from 'vitest';
import { planetRuns } from '../../src/lib/planet';

const PAL: [string, string, string] = ['#111111', '#222222', '#333333'];

describe('planetRuns', () => {
  it('covers every pixel of the disc exactly once', () => {
    const r = 12;
    const runs = planetRuns({ seed: 3, radius: r, palette: PAL });
    const seen = new Set<string>();
    for (const run of runs)
      for (let x = run.x; x < run.x + run.w; x++) {
        const k = `${x},${run.y}`;
        expect(seen.has(k)).toBe(false);
        seen.add(k);
      }
    let disc = 0;
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r) disc++;
    expect(seen.size).toBe(disc);
  });
  it('is the same for the same seed, and different for another', () => {
    const a = planetRuns({ seed: 1, radius: 10, palette: PAL });
    expect(planetRuns({ seed: 1, radius: 10, palette: PAL })).toEqual(a);
    expect(planetRuns({ seed: 2, radius: 10, palette: PAL })).not.toEqual(a);
  });
  it('keeps only the top rows when cropped to a horizon', () => {
    const runs = planetRuns({ seed: 1, radius: 20, palette: PAL, crop: 'top', cropRows: 8 });
    expect(Math.max(...runs.map((r) => r.y))).toBeLessThan(-20 + 8);
  });
});
