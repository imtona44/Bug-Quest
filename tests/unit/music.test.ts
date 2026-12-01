import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// A minimal stand-in for the Web Audio API: every node connects and returns what it was connected to.
class FakeCtx {
  static made = 0;
  static starts = 0;
  static lastAt = 0;
  static resumes = 0;
  static targets = 0;
  static suspends = 0;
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
    return { gain: this.param(), connect: (n: unknown) => n };
  }
  createOscillator() {
    const frequency = { ...this.param(), setValueAtTime: (f: number) => { FakeCtx.freqs.push(f); } };
    return { type: '', frequency, connect: (n: unknown) => n, start: (t: number) => { FakeCtx.starts++; FakeCtx.lastAt = t; }, stop() {} };
  }
  resume() {
    FakeCtx.resumes++;
    return Promise.resolve();
  }
  suspend() {
    return Promise.resolve();
  }
}

// Fresh module state for every test.
async function load() {
  vi.resetModules();
  return import('../../src/lib/music');
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  FakeCtx.made = 0;
  FakeCtx.starts = 0;
  FakeCtx.lastAt = 0;
  FakeCtx.resumes = 0;
  FakeCtx.targets = 0;
  FakeCtx.suspends = 0;
  FakeCtx.freqs = [];
  delete document.body.dataset.music;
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

describe('playlist', () => {
  it('has five tracks that cycle round', async () => {
    const { TRACKS, nextTrack } = await load();
    expect(TRACKS.length).toBe(5);
    expect([0, 1, 2, 3, 4].map(nextTrack)).toEqual([1, 2, 3, 4, 0]);
  });

  it('gives every track 16 lead steps, 8 bass steps and a positive tempo', async () => {
    const { TRACKS } = await load();
    for (const t of TRACKS) {
      expect(t.lead.length, t.name).toBe(16);
      expect(t.bass.length, t.name).toBe(8);
      expect(t.bpm, t.name).toBeGreaterThan(0);
    }
  });
});

describe('boss track', () => {
  it('has 16 lead steps, 8 bass steps and a fast tempo', async () => {
    const { BOSS_TRACK } = await load();
    expect(BOSS_TRACK.lead.length).toBe(16);
    expect(BOSS_TRACK.bass.length).toBe(8);
    expect(BOSS_TRACK.bpm).toBeGreaterThanOrEqual(140);
  });

  it('plays on a boss page, starting with its first lead note', async () => {
    vi.stubGlobal('AudioContext', FakeCtx);
    document.body.dataset.music = 'boss';
    const { BOSS_TRACK, setMusicOn, startMusic, stopMusic } = await load();
    setMusicOn(true);
    startMusic();
    vi.advanceTimersByTime(500);
    expect(FakeCtx.freqs[0]).toBe(BOSS_TRACK.lead[0]);
    stopMusic();
  });

  it('still plays the boss track after a stop and start', async () => {
    let now = 0;
    vi.stubGlobal('AudioContext', clockedCtx(() => now));
    document.body.dataset.music = 'boss';
    const { BOSS_TRACK, setMusicOn, startMusic, stopMusic } = await load();
    setMusicOn(true);
    startMusic();
    vi.advanceTimersByTime(200);
    stopMusic();
    FakeCtx.freqs = [];
    now = 50;
    startMusic();
    vi.advanceTimersByTime(200);
    expect(FakeCtx.freqs[0]).toBe(BOSS_TRACK.lead[0]);
    stopMusic();
  });

  it('never advances or writes the rotation, even after many loops', async () => {
    let now = 0;
    vi.stubGlobal('AudioContext', clockedCtx(() => now));
    document.body.dataset.music = 'boss';
    sessionStorage.setItem('bq-music-track', '2');
    const { LOOPS_PER_TRACK, BOSS_TRACK, setMusicOn, startMusic, stopMusic, TRACK_KEY } = await load();
    expect(TRACK_KEY).toBe('bq-music-track');
    setMusicOn(true);
    startMusic();
    // Each tick schedules about 0.3 s of music, so 400 half-second ticks is far more than 16 * LOOPS_PER_TRACK steps.
    const eighth = 60 / BOSS_TRACK.bpm / 2;
    expect(400 * 0.5).toBeGreaterThan(16 * LOOPS_PER_TRACK * eighth);
    for (let i = 0; i < 400; i++) {
      now += 0.5;
      vi.advanceTimersByTime(60);
    }
    stopMusic();
    expect(sessionStorage.getItem(TRACK_KEY)).toBe('2');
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

  it('moves on to the next track after the loops are done and remembers it', async () => {
    const { setMusicOn, startMusic, stopMusic, TRACK_KEY } = await load();
    setMusicOn(true);
    // The fake audio clock never moves on its own, so push it along with the timers.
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
    startMusic();
    for (let i = 0; i < 400; i++) {
      now += 0.5;
      vi.advanceTimersByTime(60);
    }
    stopMusic();
    expect(Number(sessionStorage.getItem(TRACK_KEY))).toBeGreaterThanOrEqual(1);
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
});
