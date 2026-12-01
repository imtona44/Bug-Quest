import { mulberry32 } from './sky';

export interface Run {
  x: number;
  y: number;
  w: number;
  c: string;
}

/** What makes a world's planet look like itself. `ring` is drawn by the component, `moon` too. */
export type PlanetFeature = 'polar' | 'gas' | 'dense' | 'ring' | 'dunes' | 'continents';

/** Where the sun-facing disc ends and the night side begins. */
const NIGHT = '#120f1f';

/**
 * A pixel planet as horizontal same-colour runs. Coordinates are centred on (0, 0).
 * The disc is x*x + y*y <= r*r + r (it keeps one-pixel poles, so it doesn't look clipped).
 */
export function planetRuns(o: {
  seed: number;
  radius: number;
  palette: [string, string, string];
  crop?: 'full' | 'top';
  /** With crop 'top': how many rows from the top to keep. */
  cropRows?: number;
  feature?: PlanetFeature;
}): Run[] {
  const { seed, radius: r, palette, feature } = o;
  const rand = mulberry32(seed);
  const top = o.crop === 'top';
  const rows = o.cropRows ?? r;
  const lastRow = top ? -r + rows - 1 : r;
  // The light comes from above, between top left and top right, a different way for every seed.
  const theta = Math.PI * (1.1 + rand() * 0.5);
  const lx = Math.cos(theta);
  const ly = Math.sin(theta);
  let tilt = rand() * 0.6 - 0.3;
  let bands = 2 + Math.floor(rand() * 6);
  const phase = rand();
  if (feature === 'gas') {
    bands = 9 + Math.floor(rand() * 4);
    tilt *= 0.3;
  }
  if (feature === 'dunes') {
    bands = 7 + Math.floor(rand() * 3);
    tilt = 1.4 + rand() * 0.6;
  }
  const striped = feature !== 'continents';
  // Craters sit over the whole disc, or inside the kept rows of a horizon.
  const nCraters = feature === 'gas' ? 0 : feature === 'dense' ? 10 + Math.floor(rand() * 5) : 3 + Math.floor(rand() * 3);
  const craters = Array.from({ length: nCraters }, () => {
    const y = top ? -r + 3 + Math.round(rand() * Math.max(1, rows - 6)) : Math.round((rand() * 2 - 1) * r * 0.8);
    const half = Math.sqrt(Math.max(0, r * r - y * y));
    const base = feature === 'dense' ? 1 + Math.floor(rand() * Math.max(1, r / 14)) : 1 + Math.floor(rand() * Math.max(2, r / 6));
    return { x: Math.round((rand() * 2 - 1) * half * 0.8), y, s: base };
  });
  // Continents: a coarse grid of random heights, smoothly blended.
  const G = 5;
  const grid = Array.from({ length: (G + 1) * (G + 1) }, () => rand());
  const height = (x: number, y: number) => {
    const u = ((x + r) / (2 * r)) * G;
    const v = ((y + r) / (2 * r)) * G;
    const i = Math.min(G - 1, Math.max(0, Math.floor(u)));
    const j = Math.min(G - 1, Math.max(0, Math.floor(v)));
    const fu = u - i;
    const fv = v - j;
    const g = (a: number, b: number) => grid[(j + b) * (G + 1) + i + a];
    return (g(0, 0) * (1 - fu) + g(1, 0) * fu) * (1 - fv) + (g(0, 1) * (1 - fu) + g(1, 1) * fu) * fv;
  };
  const at = (i: number) => palette[Math.max(0, Math.min(2, i))];

  const runs: Run[] = [];
  for (let y = -r; y <= lastRow; y++) {
    let cur: Run | null = null;
    for (let x = -r; x <= r; x++) {
      const d2 = x * x + y * y;
      if (d2 > r * r + r) continue;
      const lit = (x * lx + y * ly) / r + 0.35 * (1 - d2 / (r * r));
      let i = lit > 0.6 ? 2 : lit > 0.25 ? 1 : 0;
      if (!striped) i = height(x, y) > 0.5 ? Math.max(i, 1) : 0;
      else {
        const t = (y + x * tilt) / r;
        if (Math.floor((t * 0.5 + 0.5) * bands + phase) % 2 === 1) i -= 1;
      }
      if (feature === 'polar' && y < -0.75 * r) i = 2;
      for (const k of craters) {
        const dd = (x - k.x) ** 2 + (y - k.y) ** 2;
        if (dd > k.s * k.s) continue;
        const lighter = dd > (k.s - 1) ** 2 && (x - k.x) * lx + (y - k.y) * ly > 0;
        i += lighter ? 1 : -1;
      }
      let c = at(i);
      if (lit < -0.45) c = NIGHT;
      if (cur && cur.c === c && cur.x + cur.w === x) cur.w++;
      else {
        cur = { x, y, w: 1, c };
        runs.push(cur);
      }
    }
  }
  return runs;
}
