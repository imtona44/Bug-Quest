// Pixel-art sprite engine. A port of the approved engine.js: parts are shapes
// with a four-tone ramp, shaded and outlined into a W x W grid of colours.

export type Ramp = [string, string, string, string];
export type Shape = (x: number, y: number) => boolean;
export interface Part {
  f: Shape;
  r: Ramp;
  flat?: boolean;
  pat?: Shape;
}
export interface Stamp {
  x: number;
  y: number;
  rows: string[];
  c?: Record<string, string>;
  eye?: boolean;
}

/** The outline colour. */
export const O = '#1a1c2c';
const WHITE = '#f4f4f4';

export const E =
  (cx: number, cy: number, rx: number, ry: number): Shape =>
  (x, y) =>
    ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1;
export const R =
  (a: number, b: number, c: number, d: number): Shape =>
  (x, y) =>
    x >= a && x <= c && y >= b && y <= d;
export const U =
  (...f: Shape[]): Shape =>
  (x, y) =>
    f.some((g) => g(x, y));
export const D =
  (a: Shape, b: Shape): Shape =>
  (x, y) =>
    a(x, y) && !b(x, y);
export const I =
  (a: Shape, b: Shape): Shape =>
  (x, y) =>
    a(x, y) && b(x, y);
export const L =
  (x0: number, y0: number, x1: number, y1: number, t: number): Shape =>
  (x, y) => {
    const px = x + 0.5;
    const py = y + 0.5;
    const dx = x1 - x0;
    const dy = y1 - y0;
    let u = ((px - x0) * dx + (py - y0) * dy) / (dx * dx + dy * dy);
    u = Math.max(0, Math.min(1, u));
    return Math.hypot(px - (x0 + u * dx), py - (y0 + u * dy)) <= t;
  };
export const TR =
  (ax: number, ay: number, bx: number, by: number, cx: number, cy: number): Shape =>
  (x, y) => {
    const px = x + 0.5;
    const py = y + 0.5;
    const s = (p: number, q: number, r: number, s2: number, t: number, u: number) => (p - t) * (s2 - u) - (r - t) * (q - u);
    const d1 = s(px, py, ax, ay, bx, by);
    const d2 = s(px, py, bx, by, cx, cy);
    const d3 = s(px, py, cx, cy, ax, ay);
    return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
  };
/** Mirror a shape left-to-right across a grid W wide. */
export const M =
  (f: Shape, W: number): Shape =>
  (x, y) =>
    f(W - 1 - x, y) || f(x, y);

const STAMP_DEFAULTS: Record<string, string> = { o: O, w: WHITE, x: O };

export function make(W: number, parts: Part[], stamps?: Stamp[], opts?: { blink?: boolean; lid?: string }): (string | null)[] {
  const id: number[] = new Array(W * W).fill(-1);
  const col: (string | null)[] = new Array(W * W).fill(null);
  const bb = parts.map((p): [number, number, number, number] => {
    let a = W;
    let b = W;
    let c = -1;
    let d = -1;
    for (let y = 0; y < W; y++)
      for (let x = 0; x < W; x++)
        if (p.f(x, y)) {
          a = Math.min(a, x);
          b = Math.min(b, y);
          c = Math.max(c, x);
          d = Math.max(d, y);
        }
    return [a, b, c, d];
  });
  const idAt = (i: number) => id[i] as number;
  parts.forEach((p, i) => {
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) if (p.f(x, y)) id[y * W + x] = i;
  });
  for (let y = 0; y < W; y++)
    for (let x = 0; x < W; x++) {
      const i = idAt(y * W + x);
      if (i < 0) continue;
      const p = parts[i] as Part;
      const r = p.r;
      const [a, b, c, d] = bb[i] as [number, number, number, number];
      const k2 = Math.max(1, Math.round(Math.min(c - a, d - b) / 8));
      let k = r[2];
      if (!p.f(x + k2, y + k2) || !p.f(x + 1, y + 2)) k = r[1];
      else if (!p.f(x - k2, y - k2)) k = r[3];
      if (p.flat) k = r[2];
      if (p.pat && p.pat(x, y)) k = r[1];
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const X = x + dx;
        const Y = y + dy;
        if (X < 0 || Y < 0 || X >= W || Y >= W || idAt(Y * W + X) < 0 || idAt(Y * W + X) < i) {
          k = r[0];
          break;
        }
      }
      col[y * W + x] = k;
    }
  for (const s of stamps ?? []) {
    const shut = opts?.blink && s.eye;
    s.rows.forEach((row, dy) => {
      [...row].forEach((ch, dx) => {
        if (ch === '.') return;
        const X = s.x + dx;
        const Y = s.y + dy;
        if (X < 0 || Y < 0 || X >= W || Y >= W) return;
        if (shut && ch !== 'x') {
          col[Y * W + X] = opts?.lid ?? O;
          return;
        }
        col[Y * W + X] = s.c?.[ch] ?? STAMP_DEFAULTS[ch] ?? ch;
      });
    });
  }
  return col;
}

/** Draw a colour grid as an SVG: one <path> per colour, each merged horizontal run a subpath. */
export function toSvg(col: (string | null)[], W: number, size: number, label?: string): string {
  const paths = new Map<string, string>();
  for (let y = 0; y < W; y++) {
    let x = 0;
    while (x < W) {
      const c = col[y * W + x];
      if (!c || !c.startsWith('#')) {
        x++;
        continue;
      }
      let e = x;
      while (e + 1 < W && col[y * W + e + 1] === c) e++; // merge the run
      const w = e - x + 1;
      paths.set(c, `${paths.get(c) ?? ''}M${x} ${y}h${w}v1h-${w}z`);
      x = e + 1;
    }
  }
  let h = '';
  for (const [c, d] of paths) h += `<path fill="${c}" d="${d}"/>`;
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const a11y = label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${W} ${W}" shape-rendering="crispEdges" ${a11y}>${h}</svg>`;
}
