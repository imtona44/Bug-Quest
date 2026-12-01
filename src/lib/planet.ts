import { mulberry32 } from './sky';

export interface Run {
  x: number;
  y: number;
  w: number;
  c: string;
}

/** A pixel planet as horizontal same-colour runs. Coordinates are centred on (0, 0). */
export function planetRuns(o: {
  seed: number;
  radius: number;
  palette: [string, string, string];
  crop?: 'full' | 'top';
  /** With crop 'top': how many rows from the top to keep. */
  cropRows?: number;
}): Run[] {
  const { seed, radius: r, palette } = o;
  const rand = mulberry32(seed);
  // A few craters, fixed for the seed.
  const craters = Array.from({ length: 3 + Math.floor(rand() * 3) }, () => ({
    x: Math.round((rand() * 2 - 1) * r * 0.6),
    y: Math.round((rand() * 2 - 1) * r * 0.6),
    s: 1 + Math.floor(rand() * Math.max(2, r / 6)),
  }));
  const bands = 3 + Math.floor(rand() * 3);
  const lastRow = o.crop === 'top' ? -r + (o.cropRows ?? r) - 1 : r;
  const runs: Run[] = [];
  for (let y = -r; y <= lastRow; y++) {
    let cur: Run | null = null;
    for (let x = -r; x <= r; x++) {
      if (x * x + y * y > r * r) continue;
      const lit = (x + y * 0.6) / r; // light from the top left
      let c = palette[0];
      if (lit > 0.25) c = palette[1];
      if (lit > 0.6) c = palette[2];
      if (Math.floor(((y + r) / (2 * r)) * bands * 2) % 2 === 1 && lit > -0.2 && lit < 0.6) c = palette[1];
      for (const k of craters) if ((x - k.x) ** 2 + (y - k.y) ** 2 <= k.s * k.s) c = palette[2];
      if (cur && cur.c === c && cur.x + cur.w === x) cur.w++;
      else {
        cur = { x, y, w: 1, c };
        runs.push(cur);
      }
    }
  }
  return runs;
}
