import { parseSong, songFor, type Song, type Step, type Voice } from './songs';

export const MUSIC_KEY = 'bq-music';
export const POS_KEY = 'bq-music-pos';
const MASTER = 0.08;

let memoryOn: boolean | null = null;
let writeFailed = false;

export function isMusicOn(): boolean {
  if (writeFailed && memoryOn !== null) return memoryOn;
  try {
    const v = localStorage.getItem(MUSIC_KEY);
    if (v === 'on') return true;
    if (v === 'off') return false;
  } catch {
    // Blocked storage: fall through to the in-memory choice.
  }
  return memoryOn ?? false;
}

export function setMusicOn(on: boolean): void {
  memoryOn = on;
  try {
    localStorage.setItem(MUSIC_KEY, on ? 'on' : 'off');
    writeFailed = false;
  } catch {
    writeFailed = true;
  }
}

type Source = AudioScheduledSourceNode;

/** One song's output: a gain into the master, plus the echo, so a whole song can be faded at once. */
interface Bus {
  out: GainNode;
  echo: DelayNode;
  /** Every node of the chain, so it can be disconnected once it has faded. */
  nodes: AudioNode[];
  srcs: Set<Source>;
}

interface Playing {
  song: Song;
  intro: Step[];
  loop: Step[];
  stepLen: number;
  bus: Bus;
  /** Steps scheduled so far, in the timeline of the intro followed by the looping body. */
  step: number;
}

const DUTY: Record<Exclude<Voice, 'triangle'>, number> = { pulse12: 0.125, pulse25: 0.25, pulse50: 0.5 };

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let timer: ReturnType<typeof setInterval> | undefined;
let unavailable = false;
let cur: Playing | null = null;
/** Time (audio clock) of the next step to schedule. */
let at = 0;
let waves: Partial<Record<keyof typeof DUTY, PeriodicWave>> = {};
let noise: AudioBuffer | null = null;
/** Notes scheduled but not finished, so turning music off can cut them (no leftovers on a quick restart). */
const live = new Set<Source>();

function audio(): AudioContext | null {
  if (unavailable) return null;
  if (!ctx) {
    const g = globalThis as typeof globalThis & { webkitAudioContext?: typeof AudioContext };
    const AC = g.AudioContext ?? g.webkitAudioContext;
    if (!AC) {
      unavailable = true;
      return null;
    }
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = MASTER;
      master.connect(ctx.destination);
      waves = {};
      noise = null;
    } catch {
      unavailable = true;
      return null;
    }
  }
  if (ctx.state !== 'running') void ctx.resume().catch(() => {});
  return ctx;
}

/** A pulse wave of the given duty, built once: b_n = 2/(n pi) sin(n pi d). */
function pulse(a: AudioContext, v: keyof typeof DUTY): PeriodicWave {
  let w = waves[v];
  if (!w) {
    const d = DUTY[v];
    const real = new Float32Array(33);
    const imag = new Float32Array(33);
    for (let n = 1; n <= 32; n++) imag[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * d);
    w = a.createPeriodicWave(real, imag);
    waves[v] = w;
  }
  return w;
}

/** One second of white noise, made once per context. */
function noiseBuffer(a: AudioContext): AudioBuffer {
  if (!noise) {
    noise = a.createBuffer(1, a.sampleRate, a.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noise;
}

function makeBus(a: AudioContext, song: Song): Bus {
  const out = a.createGain();
  out.gain.value = 1;
  out.connect(master!);
  // Echo: 3/16 of a beat, a quarter fed back, a fifth of the lead let through.
  const echo = a.createDelay(1);
  echo.delayTime.value = (0.75 * 60) / song.bpm / 4;
  const feedback = a.createGain();
  feedback.gain.value = 0.25;
  const wet = a.createGain();
  wet.gain.value = 0.2;
  echo.connect(feedback);
  feedback.connect(echo);
  echo.connect(wet);
  wet.connect(out);
  return { out, echo, nodes: [out, echo, feedback, wet], srcs: new Set() };
}

function track(bus: Bus, s: Source): void {
  live.add(s);
  bus.srcs.add(s);
  s.onended = () => {
    live.delete(s);
    bus.srcs.delete(s);
  };
}

/** Fast attack, hold, short release: the shape of an NES note. */
function envelope(g: GainNode, t: number, dur: number, vol: number): void {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.005);
  g.gain.setValueAtTime(vol, t + Math.max(0.006, dur - 0.03));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
}

function tone(a: AudioContext, bus: Bus, voice: Voice, freqs: number[], t: number, dur: number, vol: number, arpStep = 0, vibrato = false, echo = false): void {
  const o = a.createOscillator();
  const g = a.createGain();
  if (voice === 'triangle') o.type = 'triangle';
  else o.setPeriodicWave(pulse(a, voice));
  o.frequency.setValueAtTime(freqs[0], t);
  // A chord is one oscillator whose pitch cycles through its tones.
  if (freqs.length > 1 && arpStep > 0) {
    for (let m = 1; t + m * arpStep < t + dur - 0.01; m++) o.frequency.setValueAtTime(freqs[m % freqs.length], t + m * arpStep);
  }
  envelope(g, t, dur, vol);
  o.connect(g);
  g.connect(bus.out);
  if (echo) g.connect(bus.echo);
  if (vibrato) {
    const lfo = a.createOscillator();
    const depth = a.createGain();
    lfo.frequency.value = 5.5;
    depth.gain.value = 12;
    lfo.connect(depth);
    depth.connect(o.detune);
    lfo.start(t);
    lfo.stop(t + dur + 0.05);
    track(bus, lfo);
  }
  o.start(t);
  o.stop(t + dur + 0.05);
  track(bus, o);
}

function hit(a: AudioContext, bus: Bus, kind: 'k' | 's' | 'h' | 'o', t: number): void {
  const g = a.createGain();
  if (kind === 'k') {
    const o = a.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(50, t + 0.12);
    envelope(g, t, 0.12, 0.9);
    o.connect(g);
    g.connect(bus.out);
    o.start(t);
    o.stop(t + 0.17);
    track(bus, o);
    return;
  }
  const n = a.createBufferSource();
  n.buffer = noiseBuffer(a);
  const f = a.createBiquadFilter();
  const snare = kind === 's';
  f.type = snare ? 'bandpass' : 'highpass';
  f.frequency.value = snare ? 1800 : 7000;
  if (snare) f.Q.value = 0.8;
  const dur = snare ? 0.12 : kind === 'h' ? 0.04 : 0.25;
  envelope(g, t, dur, snare ? 0.45 : 0.22);
  n.connect(f);
  f.connect(g);
  g.connect(bus.out);
  n.start(t);
  n.stop(t + dur + 0.05);
  track(bus, n);
}

function stepAt(c: Playing, i: number): Step {
  return i < c.intro.length ? c.intro[i] : c.loop[(i - c.intro.length) % c.loop.length];
}

/** Keep a timeline index inside intro + loop, wrapping into the loop. */
function wrap(c: { intro: Step[]; loop: Step[] }, i: number): number {
  const n = c.intro.length;
  return i < n ? i : n + ((i - n) % c.loop.length);
}

/** Steps a note at index i lasts: until the next token that isn't a hold. */
function span(c: Playing, i: number, lane: 'lead' | 'harmony' | 'bass'): number {
  const total = c.intro.length + c.loop.length;
  let n = 1;
  while (n < total && stepAt(c, i + n)[lane] === 'hold') n++;
  return n;
}

/** How late a step starts: odd 16ths are delayed by swing x one 16th. */
const swingOf = (c: Playing, i: number): number => (i % 2 === 1 ? (c.song.swing ?? 0) * c.stepLen : 0);

/** A note of n steps from step i lasts until the swung start of the step after it, less a small gap. */
const length = (c: Playing, i: number, n: number): number => (n * c.stepLen + swingOf(c, i + n) - swingOf(c, i)) * 0.92;

function play(a: AudioContext, c: Playing, t: number): void {
  const s = stepAt(c, c.step);
  const L = c.stepLen;
  if (typeof s.lead === 'number') {
    const n = span(c, c.step, 'lead');
    tone(a, c.bus, c.song.lead, [s.lead], t, length(c, c.step, n), 0.5, 0, n > 2, true);
  }
  if (Array.isArray(s.harmony)) {
    const n = span(c, c.step, 'harmony');
    tone(a, c.bus, 'pulse25', s.harmony, t, length(c, c.step, n), 0.3, L / 2);
  }
  if (typeof s.bass === 'number') {
    const n = span(c, c.step, 'bass');
    tone(a, c.bus, 'triangle', [s.bass], t, length(c, c.step, n), 0.55);
  }
  for (const d of s.drums) hit(a, c.bus, d, t);
}

/** Begin a song at a timeline step, on its own bus. */
function begin(a: AudioContext, song: Song, step: number, when: number): void {
  const { intro, loop } = parseSong(song);
  cur = { song, intro, loop, stepLen: 60 / song.bpm / 4, bus: makeBus(a, song), step: 0 };
  cur.step = Number.isInteger(step) && step > 0 ? wrap(cur, step) : 0;
  at = when;
}

/** Disconnect a faded song's chain once it is silent, so old nodes can be freed. */
function dropBus(bus: Bus): void {
  setTimeout(() => {
    for (const n of bus.nodes) {
      try {
        n.disconnect();
      } catch {
        // Already disconnected.
      }
    }
  }, 120);
}

/** Fade the playing song's bus over about 80 ms and stop its notes. */
function retire(a: AudioContext): void {
  if (!cur) return;
  const now = a.currentTime;
  cur.bus.out.gain.setTargetAtTime(0, now, 0.02);
  cur.bus.srcs.forEach((s) => {
    try {
      s.stop(now + 0.08);
    } catch {
      // Already stopped.
    }
    live.delete(s);
  });
  cur.bus.srcs.clear();
  dropBus(cur.bus);
  cur = null;
}

function pageSong(): Song {
  return songFor(typeof document === 'undefined' ? undefined : document.body?.dataset.song);
}

function tick(a: AudioContext): void {
  const want = pageSong();
  if (!cur || cur.song.id !== want.id) {
    retire(a);
    begin(a, want, 0, a.currentTime + 0.05);
  }
  const c = cur!;
  if (at < a.currentTime) at = a.currentTime + 0.05; // after a stall, don't play catch-up
  while (at < a.currentTime + 0.3) {
    const t = at + swingOf(c, c.step);
    play(a, c, t);
    at += c.stepLen;
    c.step = wrap(c, c.step + 1);
  }
}

function savePosition(): void {
  if (!cur) return;
  try {
    sessionStorage.setItem(POS_KEY, JSON.stringify({ song: cur.song.id, step: cur.step }));
  } catch {
    // Not saved: the next page starts the song from its intro.
  }
}

/** The saved step if it belongs to this song. It is used once, then cleared. */
function savedStep(song: Song): number {
  try {
    const raw = sessionStorage.getItem(POS_KEY);
    sessionStorage.removeItem(POS_KEY);
    const v = raw ? (JSON.parse(raw) as { song?: unknown; step?: unknown }) : null;
    if (v && v.song === song.id && typeof v.step === 'number' && Number.isInteger(v.step) && v.step > 0) return v.step;
  } catch {
    // Blocked or garbled: start from the intro.
  }
  return 0;
}

/** Start (or keep) the soundtrack if music is on. Safe to call repeatedly; never throws. */
export function startMusic(): void {
  if (!isMusicOn()) return;
  if (timer !== undefined) {
    // Already scheduled: just resume a context a first touch left suspended.
    try {
      audio();
    } catch {
      // Same.
    }
    return;
  }
  try {
    const a = audio();
    if (!a) return;
    master!.gain.cancelScheduledValues(a.currentTime);
    master!.gain.setValueAtTime(MASTER, a.currentTime);
    const song = pageSong();
    begin(a, song, savedStep(song), a.currentTime + 0.1);
    window.addEventListener('pagehide', savePosition);
    timer = setInterval(() => {
      try {
        tick(a);
      } catch {
        // Music is a bonus: never break the page.
      }
    }, 60);
  } catch {
    // Same.
  }
}

export function stopMusic(): void {
  if (timer !== undefined) clearInterval(timer);
  timer = undefined;
  try {
    window.removeEventListener('pagehide', savePosition);
  } catch {
    // No window.
  }
  if (cur) dropBus(cur.bus);
  cur = null;
  if (ctx && master) {
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
    // Cut scheduled notes after the fade, so a quick off-on doesn't replay them over the new start.
    const end = ctx.currentTime + 0.15;
    live.forEach((o) => {
      try {
        o.stop(end);
      } catch {
        // Already stopped.
      }
    });
    live.clear();
  }
}

export const musicRunning = (): boolean => ctx?.state === 'running';

/** Pause while the tab is hidden; carry on when it's back. */
export function setMusicPaused(paused: boolean): void {
  if (!ctx) return;
  // Another page may have turned music off while this one sat in the back/forward cache.
  if (!paused && !isMusicOn()) {
    stopMusic();
    return;
  }
  if (!paused && timer === undefined) return;
  void (paused ? ctx.suspend() : ctx.resume()).catch(() => {});
}
