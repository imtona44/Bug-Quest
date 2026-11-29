export interface Pt {
  x: number;
  y: number;
}
export interface Layer {
  seed: number;
  /** Canvas pixels per point: higher means fewer points. */
  density: number;
  /** Canvas pixels per second, drifting left. */
  speed: number;
  color: string;
}

/** One canvas pixel is a SCALE x SCALE block on screen. */
export const SCALE = 3;
/** About 30 fps. */
export const FRAME_MS = 33;

export const NIGHT: Layer[] = [
  { seed: 11, density: 600, speed: 2, color: '#3b3557' },
  { seed: 23, density: 2400, speed: 6, color: '#b9b2d4' },
];
export const DAY: Layer[] = [
  { seed: 37, density: 25000, speed: 3, color: '#e9e1cc' },
  { seed: 53, density: 25000, speed: 7, color: '#fffaf0' },
];
/** A cloud: [x offset, width] for each 2px-tall row. */
const CLOUD: [number, number][] = [
  [4, 8],
  [0, 16],
  [2, 12],
];
const CLOUD_W = 16;
const SHOOT_MS = 800;
const nextShoot = (now: number) => now + 20_000 + Math.random() * 20_000;

/** Small deterministic PRNG, so the same seed gives the same sky on every page. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeField(seed: number, w: number, h: number, density: number): Pt[] {
  const rand = mulberry32(seed);
  const n = Math.max(1, Math.round((w * h) / density));
  return Array.from({ length: n }, () => ({ x: Math.floor(rand() * w), y: Math.floor(rand() * h) }));
}

/** How far a layer has drifted at a wall-clock time, wrapped to [0, w). Based on Date.now(), so it carries across pages. */
export function offsetAt(timeMs: number, speed: number, w: number): number {
  if (w <= 0) return 0;
  const o = ((timeMs / 1000) * speed) % w;
  return o < 0 ? o + w : o;
}

export function startSky(canvas: HTMLCanvasElement, win: Window & typeof globalThis = window): () => void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};
  const doc = win.document;
  const still = win.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const light = win.matchMedia('(prefers-color-scheme: light)');
  const isDay = () => {
    const t = doc.documentElement.dataset.theme;
    return t ? t === 'light' : light.matches;
  };

  let w = 0;
  let h = 0;
  let day = false;
  let fields: Pt[][] = [];
  let raf = 0;
  let last = 0;
  let running = false;
  let shootAt = nextShoot(Date.now());
  let shoot: { x: number; y: number; t0: number } | null = null;

  const setup = () => {
    w = Math.ceil(win.innerWidth / SCALE);
    h = Math.ceil(win.innerHeight / SCALE);
    canvas.width = w;
    canvas.height = h;
    day = isDay();
    fields = (day ? DAY : NIGHT).map((l) => makeField(l.seed, w, h, l.density));
  };

  const draw = (now: number) => {
    ctx.clearRect(0, 0, w, h);
    const layers = day ? DAY : NIGHT;
    const pad = day ? CLOUD_W : 0;
    const span = w + pad;
    layers.forEach((layer, i) => {
      ctx.fillStyle = layer.color;
      const off = offsetAt(now, layer.speed, span);
      for (const p of fields[i]) {
        // Wrap over w + pad so a cloud slides fully off the left edge before it reappears on the right.
        const x = Math.floor((((p.x - off) % span) + span) % span) - pad;
        if (day) CLOUD.forEach(([dx, cw], r) => ctx.fillRect(x + dx, p.y + r * 2, cw, 2));
        else ctx.fillRect(x, p.y, 1, 1);
      }
    });
    if (still || day) return;
    if (!shoot && now >= shootAt) {
      shoot = { x: Math.floor(w * (0.4 + Math.random() * 0.6)), y: Math.floor(h * Math.random() * 0.4), t0: now };
    }
    if (shoot) {
      const k = (now - shoot.t0) / SHOOT_MS;
      if (k >= 1) {
        shoot = null;
        shootAt = nextShoot(now);
      } else {
        const hx = shoot.x - k * 40;
        const hy = shoot.y + k * 20;
        for (let j = 5; j >= 0; j--) {
          ctx.fillStyle = j === 0 ? '#ffcf4a' : '#3b3557';
          ctx.fillRect(Math.floor(hx + j * 2), Math.floor(hy - j), 1, 1);
        }
      }
    }
  };

  const frame = (ts: number) => {
    raf = win.requestAnimationFrame(frame);
    if (ts - last < FRAME_MS) return;
    last = ts;
    draw(Date.now());
  };
  const start = () => {
    if (still || running) return;
    running = true;
    last = 0;
    raf = win.requestAnimationFrame(frame);
  };
  const stop = () => {
    running = false;
    win.cancelAnimationFrame(raf);
  };
  const redraw = () => {
    setup();
    draw(Date.now());
  };
  const onVisibility = () => (doc.hidden ? stop() : start());

  redraw();
  if (still) canvas.dataset.still = '';
  start();
  doc.addEventListener('visibilitychange', onVisibility);
  win.addEventListener('resize', redraw);
  light.addEventListener('change', redraw);
  const observer = typeof win.MutationObserver === 'function' ? new win.MutationObserver(redraw) : null;
  observer?.observe(doc.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  return () => {
    stop();
    doc.removeEventListener('visibilitychange', onVisibility);
    win.removeEventListener('resize', redraw);
    light.removeEventListener('change', redraw);
    observer?.disconnect();
  };
}
