export type SoundName = 'click' | 'correct' | 'wrong' | 'squash' | 'clear' | 'gameover' | 'slash' | 'strike' | 'win' | 'lose';
export const SOUND_KEY = 'bq-sound';

const MASTER_VOLUME = 0.3;
const listeners = new Set<(muted: boolean) => void>();
// Used when localStorage is blocked.
let memoryMuted: boolean | null = null;
// True once a write failed: reads may still work but return a stale value, so the newest choice wins.
let writeFailed = false;

export function isMuted(): boolean {
  if (writeFailed && memoryMuted !== null) return memoryMuted;
  try {
    const v = localStorage.getItem(SOUND_KEY);
    if (v === 'off') return true;
    if (v === 'on') return false;
  } catch {
    // Blocked storage: fall through to the in-memory choice.
  }
  return memoryMuted ?? false;
}

export function setMuted(muted: boolean): void {
  memoryMuted = muted;
  try {
    localStorage.setItem(SOUND_KEY, muted ? 'off' : 'on');
    writeFailed = false;
  } catch {
    writeFailed = true;
    // Blocked storage: the in-memory choice keeps this session right.
  }
  listeners.forEach((fn) => fn(muted));
}

export function subscribeMuted(fn: (muted: boolean) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

interface Audio {
  ctx: AudioContext;
  master: GainNode;
}
let audio: Audio | null = null;
let unavailable = false;

// Built lazily on the first play: browsers only allow sound after a user gesture.
function getAudio(): Audio | null {
  if (unavailable) return null;
  if (!audio) {
    const g = globalThis as typeof globalThis & { webkitAudioContext?: typeof AudioContext };
    const AC = g.AudioContext ?? g.webkitAudioContext;
    if (!AC) {
      unavailable = true;
      return null;
    }
    try {
      const ctx = new AC();
      const master = ctx.createGain();
      master.gain.value = MASTER_VOLUME;
      master.connect(ctx.destination);
      audio = { ctx, master };
    } catch {
      unavailable = true;
      return null;
    }
  }
  if (audio.ctx.state !== 'running') void audio.ctx.resume().catch(() => {});
  return audio;
}

/** A gain node with a 5 ms attack and an exponential release, wired to the master. */
function envelope(a: Audio, start: number, dur: number): GainNode {
  const g = a.ctx.createGain();
  const t = a.ctx.currentTime + start;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(1, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  g.connect(a.master);
  return g;
}

function tone(a: Audio, type: OscillatorType, f0: number, f1: number, start: number, dur: number): void {
  const o = a.ctx.createOscillator();
  const t = a.ctx.currentTime + start;
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  o.connect(envelope(a, start, dur));
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(a: Audio, start: number, dur: number): void {
  const length = Math.ceil(a.ctx.sampleRate * dur);
  const buffer = a.ctx.createBuffer(1, length, a.ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  const src = a.ctx.createBufferSource();
  src.buffer = buffer;
  const filter = a.ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 1200;
  src.connect(filter).connect(envelope(a, start, dur));
  const t = a.ctx.currentTime + start;
  src.start(t);
  src.stop(t + dur + 0.02);
}

export function play(name: SoundName): void {
  if (isMuted()) return;
  try {
    const a = getAudio();
    if (!a) return;
    switch (name) {
      case 'click':
        tone(a, 'square', 880, 880, 0, 0.04);
        break;
      case 'correct':
        tone(a, 'square', 660, 660, 0, 0.07);
        tone(a, 'square', 990, 990, 0.07, 0.11);
        break;
      case 'wrong':
        tone(a, 'triangle', 220, 140, 0, 0.16);
        break;
      case 'squash':
        noise(a, 0, 0.06);
        tone(a, 'square', 180, 90, 0, 0.09);
        break;
      case 'clear':
        // Starts 0.2 s late so it follows the "correct" blip of the final answer instead of covering it.
        [523, 659, 784].forEach((f, i) => tone(a, 'square', f, f, 0.2 + i * 0.09, 0.09));
        tone(a, 'square', 1047, 1047, 0.2 + 3 * 0.09, 0.26);
        break;
      case 'gameover':
        // A falling four-note phrase, slightly delayed so it follows the last "wrong" buzz.
        [392, 330, 262].forEach((f, i) => tone(a, 'square', f, f, 0.1 + i * 0.12, 0.12));
        tone(a, 'square', 196, 196, 0.1 + 3 * 0.12, 0.3);
        break;
      case 'slash':
        noise(a, 0, 0.08);
        tone(a, 'square', 1400, 300, 0, 0.18);
        break;
      case 'strike':
        tone(a, 'square', 110, 55, 0, 0.22);
        noise(a, 0, 0.12);
        break;
      case 'win':
        [523, 659, 784, 1047, 1319].forEach((f, i) => tone(a, 'square', f, f, 0.2 + i * 0.1, 0.1));
        tone(a, 'square', 1047, 1047, 0.75, 0.55);
        tone(a, 'triangle', 523, 523, 0.75, 0.6);
        break;
      case 'lose':
        [392, 349, 311, 262].forEach((f, i) => tone(a, 'square', f, f, 0.1 + i * 0.16, 0.16));
        tone(a, 'triangle', 131, 98, 0.75, 0.45);
        break;
    }
  } catch {
    // Sound is a bonus: never let it break the page.
  }
}
