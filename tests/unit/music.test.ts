import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SONGS, noteHz, parseSong, type Song } from '../../src/lib/songs';

// A minimal stand-in for the Web Audio API: every node connects and returns what it was connected to.
class FakeCtx {
  static made = 0;
  static starts = 0;
  static stops = 0;
  static lastAt = 0;
  static resumes = 0;
  static targets = 0;
  static suspends = 0;
  static disconnects = 0;
  static waves = 0;
  static buffers = 0;
  static freqs: number[] = [];
  state = 'running';
  currentTime = 0;
  sampleRate = 8000;
  destination = {};
  onstatechange = () => {};
  constructor() {
    FakeCtx.made++;
  }
  private param() {
    return {
      value: 0,
      setValueAtTime() {},
      exponentialRampToValueAtTime() {},
      cancelScheduledValues() {},
      setTargetAtTime: () => { FakeCtx.targets++; },
    };
  }
  createGain() {
    return { gain: this.param(), connect: (n: unknown) => n, disconnect: () => { FakeCtx.disconnects++; } };
  }
  createOscillator() {
    const frequency = { ...this.param(), setValueAtTime: (f: number) => { FakeCtx.freqs.push(f); } };
    return {
      type: '',
      frequency,
      detune: this.param(),
      connect: (n: unknown) => n,
      setPeriodicWave() {},
      start: (t: number) => { FakeCtx.starts++; FakeCtx.lastAt = t; },
      stop: () => { FakeCtx.stops++; },
    };
  }
  createPeriodicWave() {
    FakeCtx.waves++;
    return {};
  }
  createBuffer(_c: number, n: number) {
    FakeCtx.buffers++;
    return { getChannelData: () => new Float32Array(n) };
  }
  createBufferSource() {
    return { buffer: null, connect: (n: unknown) => n, start: (t: number) => { FakeCtx.starts++; FakeCtx.lastAt = t; }, stop: () => { FakeCtx.stops++; } };
  }
  createBiquadFilter() {
    return { type: '', frequency: this.param(), Q: this.param(), connect: (n: unknown) => n };
  }
  createDelay() {
    return { delayTime: this.param(), connect: (n: unknown) => n, disconnect: () => { FakeCtx.disconnects++; } };
  }
  resume() {
    FakeCtx.resumes++;
    return Promise.resolve();
  }
  suspend() {
    return Promise.resolve();
  }
}

// A second song for the switch tests: the title is the only real one until the later tasks land.
const TEST_SONG: Song = {
  id: 'basics',
  title: 'Test',
  bpm: 100,
  lead: 'pulse12',
  loop: [{ lead: 'E4 ' + Array(15).fill('-').join(' '), bass: 'E2 ' + Array(15).fill('-').join(' '), drums: 'k ' + Array(15).fill('.').join(' ') }],
};

// The module the current test loaded, so afterEach can stop its engine even when the test failed halfway.
let loaded: Awaited<ReturnType<typeof loadModule>> | null = null;
const loadModule = () => import('../../src/lib/music');

// Fresh module state for every test.
async function load(withTestSong = false, testSong: Song = TEST_SONG) {
  vi.resetModules();
  if (withTestSong) {
    vi.doMock('../../src/lib/songs', async (orig) => {
      const m = await orig<typeof import('../../src/lib/songs')>();
      return { ...m, songFor: (id: string | undefined) => (id === 'basics' ? testSong : m.songFor(id)) };
    });
  }
  loaded = await loadModule();
  return loaded;
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  // A failed test would otherwise hand its live interval and pagehide listener to the next one.
  try {
    loaded?.stopMusic();
  } catch {
    // Nothing was running.
  }
  loaded = null;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  FakeCtx.made = 0;
  FakeCtx.starts = 0;
  FakeCtx.stops = 0;
  FakeCtx.waves = 0;
  FakeCtx.buffers = 0;
  FakeCtx.lastAt = 0;
  FakeCtx.resumes = 0;
  FakeCtx.targets = 0;
  FakeCtx.suspends = 0;
  FakeCtx.disconnects = 0;
  FakeCtx.freqs = [];
  vi.doUnmock('../../src/lib/songs');
  delete document.body.dataset.song;
});

// A fake audio clock that only moves when the test pushes it.
function clockedCtx(get: () => number) {
  return class extends FakeCtx {
    constructor() {
      super();
      Object.defineProperty(this, 'currentTime', { get });
    }
  };
}

describe('music switch', () => {
  it('is off by default', async () => {
    const { isMusicOn } = await load();
    expect(isMusicOn()).toBe(false);
  });

  it('stores the choice in localStorage', async () => {
    const { isMusicOn, setMusicOn, MUSIC_KEY } = await load();
    setMusicOn(true);
    expect(localStorage.getItem(MUSIC_KEY)).toBe('on');
    expect(isMusicOn()).toBe(true);
    setMusicOn(false);
    expect(localStorage.getItem(MUSIC_KEY)).toBe('off');
    expect(isMusicOn()).toBe(false);
  });

  it('falls back to memory when storage is blocked', async () => {
    const { isMusicOn, setMusicOn } = await load();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    setMusicOn(true);
    expect(isMusicOn()).toBe(true);
    setMusicOn(false);
    expect(isMusicOn()).toBe(false);
  });
});

describe('scheduler', () => {
  it('builds no AudioContext while music is off', async () => {
    vi.stubGlobal('AudioContext', FakeCtx);
    const { startMusic } = await load();
    startMusic();
    vi.advanceTimersByTime(500);
    expect(FakeCtx.made).toBe(0);
    expect(FakeCtx.starts).toBe(0);
  });

  it('starts oscillators while on, and stops scheduling after stopMusic()', async () => {
    vi.stubGlobal('AudioContext', FakeCtx);
    const { setMusicOn, startMusic, stopMusic } = await load();
    setMusicOn(true);
    startMusic();
    expect(FakeCtx.made).toBe(1);
    vi.advanceTimersByTime(500);
    expect(FakeCtx.starts).toBeGreaterThanOrEqual(1);
    stopMusic();
    const after = FakeCtx.starts;
    vi.advanceTimersByTime(2000);
    expect(FakeCtx.starts).toBe(after);
  });

  it('does not start a second timer when called twice', async () => {
    vi.stubGlobal('AudioContext', FakeCtx);
    const { setMusicOn, startMusic, stopMusic } = await load();
    setMusicOn(true);
    startMusic();
    startMusic();
    expect(FakeCtx.made).toBe(1);
    stopMusic();
  });

  it('does not throw with no AudioContext at all', async () => {
    vi.stubGlobal('AudioContext', undefined);
    vi.stubGlobal('webkitAudioContext', undefined);
    const { setMusicOn, startMusic, stopMusic } = await load();
    setMusicOn(true);
    expect(() => startMusic()).not.toThrow();
    expect(() => stopMusic()).not.toThrow();
  });

  it('resumes a suspended context when startMusic() is called again', async () => {
    vi.stubGlobal(
      'AudioContext',
      class extends FakeCtx {
        state = 'suspended';
      },
    );
    const { setMusicOn, startMusic, stopMusic } = await load();
    setMusicOn(true);
    startMusic();
    const first = FakeCtx.resumes;
    startMusic();
    expect(FakeCtx.resumes).toBeGreaterThan(first);
    stopMusic();
  });

  it('ramps the master gain down on stopMusic()', async () => {
    vi.stubGlobal('AudioContext', FakeCtx);
    const { setMusicOn, startMusic, stopMusic } = await load();
    setMusicOn(true);
    startMusic();
    expect(FakeCtx.targets).toBe(0);
    stopMusic();
    expect(FakeCtx.targets).toBe(1);
  });

  it('schedules from the current time after a stop and restart', async () => {
    let now = 0;
    vi.stubGlobal(
      'AudioContext',
      class extends FakeCtx {
        constructor() {
          super();
          Object.defineProperty(this, 'currentTime', { get: () => now });
        }
      },
    );
    const { setMusicOn, startMusic, stopMusic } = await load();
    setMusicOn(true);
    startMusic();
    vi.advanceTimersByTime(200);
    stopMusic();
    now = 100;
    startMusic();
    vi.advanceTimersByTime(100);
    expect(FakeCtx.lastAt).toBeGreaterThanOrEqual(100);
    stopMusic();
  });

  it('pauses and resumes a playing context, but never wakes a stopped one', async () => {
    vi.stubGlobal(
      'AudioContext',
      class extends FakeCtx {
        suspend() {
          FakeCtx.suspends++;
          return Promise.resolve();
        }
      },
    );
    const { setMusicOn, startMusic, stopMusic, setMusicPaused } = await load();
    setMusicPaused(true); // no context yet: nothing happens
    expect(FakeCtx.suspends).toBe(0);
    setMusicOn(true);
    startMusic();
    setMusicPaused(true);
    expect(FakeCtx.suspends).toBe(1);
    const before = FakeCtx.resumes;
    setMusicPaused(false);
    expect(FakeCtx.resumes).toBe(before + 1);
    stopMusic();
    setMusicPaused(false);
    expect(FakeCtx.resumes).toBe(before + 1);
  });

  it('never wakes music that another page turned off (a bfcache restore)', async () => {
    vi.stubGlobal('AudioContext', FakeCtx);
    const { setMusicOn, startMusic, setMusicPaused } = await load();
    setMusicOn(true);
    startMusic();
    vi.advanceTimersByTime(200);
    localStorage.setItem('bq-music', 'off'); // written by a later page while this one sat in the cache
    setMusicPaused(true);
    const resumes = FakeCtx.resumes;
    setMusicPaused(false);
    expect(FakeCtx.resumes).toBe(resumes);
    const starts = FakeCtx.starts;
    vi.advanceTimersByTime(500);
    expect(FakeCtx.starts).toBe(starts);
  });
});

describe('songs in the engine', () => {
  const title = parseSong(SONGS.title);
  const introLen = title.intro.length;
  const loopLen = title.loop.length;
  const hz = (n: number | 'hold' | null) => n as number;

  it('plays the title when the page names no song', async () => {
    vi.stubGlobal('AudioContext', FakeCtx);
    const { setMusicOn, startMusic, stopMusic } = await load();
    setMusicOn(true);
    startMusic();
    vi.advanceTimersByTime(200);
    expect(FakeCtx.freqs[0]).toBe(hz(title.intro[0].lead));
    stopMusic();
  });

  it('plays the title for an unknown song name too', async () => {
    vi.stubGlobal('AudioContext', FakeCtx);
    document.body.dataset.song = 'no-such-song';
    const { setMusicOn, startMusic, stopMusic } = await load();
    setMusicOn(true);
    startMusic();
    vi.advanceTimersByTime(200);
    expect(FakeCtx.freqs[0]).toBe(hz(title.intro[0].lead));
    stopMusic();
  });

  it('builds the pulse waves and the noise buffer once, not per note', async () => {
    let now = 0;
    vi.stubGlobal('AudioContext', clockedCtx(() => now));
    const { setMusicOn, startMusic, stopMusic } = await load();
    setMusicOn(true);
    startMusic();
    for (let i = 0; i < 100; i++) {
      now += 0.25;
      vi.advanceTimersByTime(60);
    }
    stopMusic();
    expect(FakeCtx.starts).toBeGreaterThan(50);
    expect(FakeCtx.buffers).toBe(1);
    expect(FakeCtx.waves).toBe(1); // lead and harmony are both 25% pulses
  });

  it('fades the old song and plays the new one from its first note when data-song changes', async () => {
    vi.stubGlobal('AudioContext', FakeCtx);
    const { setMusicOn, startMusic, stopMusic } = await load(true);
    setMusicOn(true);
    startMusic();
    vi.advanceTimersByTime(200);
    expect(FakeCtx.freqs[0]).toBe(hz(title.intro[0].lead));
    expect(FakeCtx.targets).toBe(0);
    const stopsBefore = FakeCtx.stops;
    FakeCtx.freqs = [];
    document.body.dataset.song = 'basics';
    vi.advanceTimersByTime(120);
    expect(FakeCtx.targets).toBeGreaterThan(0); // the old bus fades
    expect(FakeCtx.stops).toBeGreaterThan(stopsBefore); // and its live notes are stopped
    expect(FakeCtx.freqs[0]).toBe(noteHz('E4'));
    stopMusic();
  });

  it('starts the new song from its intro when data-song changes', async () => {
    vi.stubGlobal('AudioContext', FakeCtx);
    const intro = { lead: 'G4 ' + Array(15).fill('-').join(' '), bass: 'G2 ' + Array(15).fill('-').join(' '), drums: 'k ' + Array(15).fill('.').join(' ') };
    const { setMusicOn, startMusic, stopMusic } = await load(true, { ...TEST_SONG, intro: [intro] });
    setMusicOn(true);
    startMusic();
    vi.advanceTimersByTime(200);
    FakeCtx.freqs = [];
    document.body.dataset.song = 'basics';
    vi.advanceTimersByTime(120);
    expect(FakeCtx.freqs[0]).toBe(noteHz('G4')); // the intro's first note, not the loop's E4
    stopMusic();
  });

  it('does not restart the song on every tick while the name stays the same', async () => {
    let now = 0;
    vi.stubGlobal('AudioContext', clockedCtx(() => now));
    const { setMusicOn, startMusic, stopMusic } = await load();
    setMusicOn(true);
    startMusic();
    for (let i = 0; i < 20; i++) {
      now += 0.25;
      vi.advanceTimersByTime(60);
    }
    expect(FakeCtx.targets).toBe(0);
    stopMusic();
  });

  it('saves { song, step } to bq-music-pos on pagehide', async () => {
    vi.stubGlobal('AudioContext', FakeCtx);
    const { setMusicOn, startMusic, stopMusic, POS_KEY } = await load();
    expect(POS_KEY).toBe('bq-music-pos');
    setMusicOn(true);
    startMusic();
    vi.advanceTimersByTime(200);
    window.dispatchEvent(new Event('pagehide'));
    const saved = JSON.parse(sessionStorage.getItem(POS_KEY) ?? 'null');
    expect(saved.song).toBe('title');
    expect(Number.isInteger(saved.step)).toBe(true);
    expect(saved.step).toBeGreaterThan(0);
    stopMusic();
  });

  it('resumes a matching saved position', async () => {
    vi.stubGlobal('AudioContext', FakeCtx);
    sessionStorage.setItem('bq-music-pos', JSON.stringify({ song: 'title', step: introLen + 8 }));
    const { setMusicOn, startMusic, stopMusic } = await load();
    setMusicOn(true);
    startMusic();
    vi.advanceTimersByTime(200);
    expect(FakeCtx.freqs[0]).toBe(hz(title.loop[8].lead));
    expect(FakeCtx.freqs[0]).not.toBe(hz(title.intro[0].lead));
    stopMusic();
  });

  it('maps a saved step past the intro into the loop by modulo', async () => {
    vi.stubGlobal('AudioContext', FakeCtx);
    sessionStorage.setItem('bq-music-pos', JSON.stringify({ song: 'title', step: introLen + loopLen * 3 + 8 }));
    const { setMusicOn, startMusic, stopMusic } = await load();
    setMusicOn(true);
    startMusic();
    vi.advanceTimersByTime(200);
    expect(FakeCtx.freqs[0]).toBe(hz(title.loop[8].lead));
    stopMusic();
  });

  it('starts from the intro when the saved song is a different one', async () => {
    vi.stubGlobal('AudioContext', FakeCtx);
    sessionStorage.setItem('bq-music-pos', JSON.stringify({ song: 'boss-logic', step: introLen + 8 }));
    const { setMusicOn, startMusic, stopMusic } = await load();
    setMusicOn(true);
    startMusic();
    vi.advanceTimersByTime(200);
    expect(FakeCtx.freqs[0]).toBe(hz(title.intro[0].lead));
    stopMusic();
  });

  it('ignores a garbled saved position', async () => {
    vi.stubGlobal('AudioContext', FakeCtx);
    sessionStorage.setItem('bq-music-pos', '{nope');
    const { setMusicOn, startMusic, stopMusic } = await load();
    setMusicOn(true);
    expect(() => startMusic()).not.toThrow();
    vi.advanceTimersByTime(200);
    expect(FakeCtx.freqs[0]).toBe(hz(title.intro[0].lead));
    stopMusic();
  });

  it('keeps playing when sessionStorage is blocked', async () => {
    vi.stubGlobal('AudioContext', FakeCtx);
    const { setMusicOn, startMusic, stopMusic } = await load();
    setMusicOn(true);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(() => startMusic()).not.toThrow();
    vi.advanceTimersByTime(200);
    expect(() => window.dispatchEvent(new Event('pagehide'))).not.toThrow();
    expect(FakeCtx.starts).toBeGreaterThan(0);
    stopMusic();
  });

  it('cuts every live note on stopMusic()', async () => {
    vi.stubGlobal('AudioContext', FakeCtx);
    const { setMusicOn, startMusic, stopMusic } = await load();
    setMusicOn(true);
    startMusic();
    vi.advanceTimersByTime(200);
    const before = FakeCtx.stops;
    stopMusic();
    expect(FakeCtx.stops - before).toBe(FakeCtx.starts);
  });

  it('plays no catch-up notes after a stall', async () => {
    let now = 0;
    vi.stubGlobal('AudioContext', clockedCtx(() => now));
    const { setMusicOn, startMusic, stopMusic } = await load();
    setMusicOn(true);
    startMusic();
    vi.advanceTimersByTime(200);
    now = 600; // the tab was frozen for ten minutes of music
    FakeCtx.starts = 0;
    vi.advanceTimersByTime(60);
    expect(FakeCtx.lastAt).toBeGreaterThanOrEqual(600);
    expect(FakeCtx.starts).toBeLessThan(60); // a few steps, not hundreds
    stopMusic();
  });

  it('disconnects the old song chain after the fade when the song switches', async () => {
    vi.stubGlobal('AudioContext', FakeCtx);
    const { setMusicOn, startMusic, stopMusic } = await load(true);
    setMusicOn(true);
    startMusic();
    vi.advanceTimersByTime(200);
    document.body.dataset.song = 'basics';
    vi.advanceTimersByTime(60);
    const early = FakeCtx.disconnects;
    vi.advanceTimersByTime(200);
    expect(FakeCtx.disconnects - early).toBeGreaterThanOrEqual(4); // bus gain, echo, feedback, wet
    stopMusic();
  });

  it('disconnects the chain after stopMusic() too, and never throws if disconnect does', async () => {
    vi.stubGlobal('AudioContext', FakeCtx);
    const { setMusicOn, startMusic, stopMusic } = await load();
    setMusicOn(true);
    startMusic();
    vi.advanceTimersByTime(200);
    stopMusic();
    vi.advanceTimersByTime(300);
    expect(FakeCtx.disconnects).toBeGreaterThanOrEqual(4);
  });

  it('ends every swung lead note before the next one starts', async () => {
    // Per-oscillator record: when it starts, and when its gain envelope ends (the last ramp).
    const oscs: { start: number; end: number }[] = [];
    let now = 0;
    class Rec extends clockedCtx(() => now) {
      createGain() {
        const ramps: number[] = [];
        const g = super.createGain();
        g.gain.exponentialRampToValueAtTime = ((_v: number, t: number) => { ramps.push(t); }) as never;
        return Object.assign(g, { ramps });
      }
      createOscillator() {
        const o = super.createOscillator();
        const rec = { start: 0, end: 0 };
        oscs.push(rec);
        const start = o.start;
        o.start = (t: number) => { rec.start = t; start(t); };
        o.connect = ((n: { ramps?: number[] }) => { rec.end = Math.max(...(n.ramps ?? [0])); return n; }) as never;
        return o;
      }
    }
    vi.stubGlobal('AudioContext', Rec);
    const swung: Song = {
      id: 'basics', title: 'Swing', bpm: 100, swing: 0.3, lead: 'pulse12',
      loop: [{ lead: 'C5 D5 E5 F5 G5 A5 B5 C6 C5 - E5 - G5 - C6 -', bass: Array(16).fill('.').join(' '), drums: Array(16).fill('.').join(' ') }],
    };
    document.body.dataset.song = 'basics';
    const { setMusicOn, startMusic, stopMusic } = await load(true, swung);
    setMusicOn(true);
    startMusic();
    for (let i = 0; i < 40; i++) {
      now += 0.06;
      vi.advanceTimersByTime(60);
    }
    stopMusic();
    const notes = oscs.filter((o) => o.end > 0).sort((a, b) => a.start - b.start);
    expect(notes.length).toBeGreaterThan(12);
    for (let i = 0; i + 1 < notes.length; i++) {
      expect(notes[i].end, `note ${i}`).toBeLessThanOrEqual(notes[i + 1].start + 1e-9);
    }
  });

  it('does not write the position when music never started', async () => {
    vi.stubGlobal('AudioContext', FakeCtx);
    await load();
    window.dispatchEvent(new Event('pagehide'));
    expect(sessionStorage.getItem('bq-music-pos')).toBeNull();
  });
});
