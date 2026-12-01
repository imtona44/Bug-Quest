export const MUSIC_KEY = 'bq-music';
export const TRACK_KEY = 'bq-music-track';
/** Loops of each track before the playlist moves on. */
export const LOOPS_PER_TRACK = 8;
const MASTER = 0.08;

export interface Track {
  name: string;
  bpm: number;
  wave: OscillatorType;
  /** 16 eighth-note lead steps in Hz (0 = rest). */
  lead: number[];
  /** 8 quarter-note bass steps in Hz. */
  bass: number[];
  /** Soft held pad every 8 steps (Deep space). */
  pad?: boolean;
}

/** Original chiptune loops written for Bug Quest. */
export const TRACKS: Track[] = [
  { name: 'Starmap', bpm: 84, wave: 'triangle', lead: [523, 659, 784, 659, 587, 698, 880, 698, 523, 659, 784, 1047, 988, 784, 659, 587], bass: [131, 131, 175, 175, 147, 147, 196, 196] },
  { name: 'Adventure', bpm: 132, wave: 'square', lead: [659, 659, 784, 880, 784, 659, 587, 523, 587, 659, 587, 523, 494, 523, 587, 0], bass: [165, 165, 220, 220, 196, 196, 147, 147] },
  { name: 'Deep space', bpm: 60, wave: 'sine', lead: [440, 0, 523, 0, 494, 0, 392, 0, 440, 0, 587, 0, 523, 0, 494, 0], bass: [110, 110, 110, 110, 98, 98, 98, 98], pad: true },
  { name: 'Moon base', bpm: 96, wave: 'triangle', lead: [440, 523, 587, 659, 784, 659, 587, 523, 440, 392, 440, 523, 587, 523, 440, 0], bass: [110, 110, 147, 147, 131, 131, 98, 98] },
  { name: 'Bug hunt', bpm: 112, wave: 'square', lead: [330, 0, 392, 330, 0, 440, 392, 0, 330, 0, 494, 440, 392, 0, 330, 294], bass: [82, 82, 98, 98, 110, 110, 98, 98] },
];

/** Original driving minor loop for boss fights. Not part of the rotation. */
export const BOSS_TRACK: Track = { name: 'Boss', bpm: 150, wave: 'square', lead: [220, 0, 262, 220, 0, 330, 311, 0, 220, 0, 262, 294, 330, 0, 311, 262], bass: [55, 55, 55, 55, 65, 65, 58, 58] };
const bossPage = () => typeof document !== 'undefined' && document.body?.dataset.music === 'boss';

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

export function nextTrack(i: number): number {
  return (i + 1) % TRACKS.length;
}

function readTrack(): number {
  try {
    const n = Number(sessionStorage.getItem(TRACK_KEY));
    return Number.isInteger(n) && n >= 0 && n < TRACKS.length ? n : 0;
  } catch {
    return 0;
  }
}
function writeTrack(i: number): void {
  try {
    sessionStorage.setItem(TRACK_KEY, String(i));
  } catch {
    // Not saved: the next page starts from track 0.
  }
}

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let timer: ReturnType<typeof setInterval> | undefined;
let unavailable = false;
/** Notes scheduled but not finished, so turning music off can cut them (no leftovers on a quick restart). */
const live = new Set<OscillatorNode>();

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
    } catch {
      unavailable = true;
      return null;
    }
  }
  if (ctx.state !== 'running') void ctx.resume().catch(() => {});
  return ctx;
}

function note(a: AudioContext, f: number, t: number, dur: number, wave: OscillatorType, vol: number): void {
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = wave;
  o.frequency.setValueAtTime(f, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master!);
  o.start(t);
  o.stop(t + dur + 0.05);
  live.add(o);
  o.onended = () => live.delete(o);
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
    let track = readTrack();
    let step = 0;
    let at = a.currentTime + 0.1;
    timer = setInterval(() => {
      try {
        const boss = bossPage();
        const t = boss ? BOSS_TRACK : TRACKS[track];
        const len = 60 / t.bpm / 2; // an eighth note
        if (at < a.currentTime) at = a.currentTime + 0.05; // after a stall, don't play catch-up
        while (at < a.currentTime + 0.3) {
          const k = step % 16;
          const lead = t.lead[k];
          if (lead) note(a, lead, at, len * 0.9, t.wave, 0.5);
          if (k % 2 === 0) note(a, t.bass[(k / 2) % 8], at, len * 1.8, 'triangle', 0.6);
          if (t.pad && k % 8 === 0) note(a, (t.lead[(k + 4) % 16] || 440) / 2, at, len * 7, 'sine', 0.25);
          at += len;
          step++;
          if (boss) {
            if (step >= 16) step = 0;
          } else if (step >= 16 * LOOPS_PER_TRACK) {
            step = 0;
            track = nextTrack(track);
            writeTrack(track);
          }
        }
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
  if (!paused && timer === undefined) return;
  void (paused ? ctx.suspend() : ctx.resume()).catch(() => {});
}
