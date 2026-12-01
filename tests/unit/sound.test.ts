import { afterEach, describe, expect, it, vi } from 'vitest';

// A minimal stand-in for the Web Audio API: every node connects and returns what it was connected to.
class FakeCtx {
  static made = 0;
  static starts = 0;
  static oscs = 0;
  static sources = 0;
  state = 'running';
  currentTime = 0;
  sampleRate = 8000;
  destination = {};
  constructor() {
    FakeCtx.made++;
  }
  private param() {
    return { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} };
  }
  createGain() {
    return { gain: this.param(), connect: (n: unknown) => n };
  }
  createOscillator() {
    FakeCtx.oscs++;
    return { type: '', frequency: this.param(), connect: (n: unknown) => n, start: () => { FakeCtx.starts++; }, stop() {} };
  }
  createBuffer(_channels: number, length: number) {
    return { getChannelData: () => new Float32Array(length) };
  }
  createBufferSource() {
    FakeCtx.sources++;
    return { buffer: null, connect: (n: unknown) => n, start: () => { FakeCtx.starts++; }, stop() {} };
  }
  createBiquadFilter() {
    return { type: '', frequency: this.param(), connect: (n: unknown) => n };
  }
  resume() {
    return Promise.resolve();
  }
}

// Fresh module state (lazy AudioContext, memory fallback) for every test.
async function load() {
  vi.resetModules();
  return import('../../src/lib/sound');
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  FakeCtx.made = 0;
  FakeCtx.starts = 0;
  FakeCtx.oscs = 0;
  FakeCtx.sources = 0;
});

describe('sound', () => {
  it('starts unmuted', async () => {
    const { isMuted } = await load();
    expect(isMuted()).toBe(false);
  });

  it('remembers mute in localStorage', async () => {
    const { isMuted, setMuted, SOUND_KEY } = await load();
    setMuted(true);
    expect(localStorage.getItem(SOUND_KEY)).toBe('off');
    expect(isMuted()).toBe(true);
    setMuted(false);
    expect(localStorage.getItem(SOUND_KEY)).toBe('on');
    expect(isMuted()).toBe(false);
  });

  it('never builds an AudioContext while muted', async () => {
    vi.stubGlobal('AudioContext', FakeCtx);
    const { play, setMuted } = await load();
    setMuted(true);
    play('click');
    play('clear');
    expect(FakeCtx.made).toBe(0);
  });

  it('builds one AudioContext and plays all six sounds', async () => {
    vi.stubGlobal('AudioContext', FakeCtx);
    const { play } = await load();
    const expected = { click: 1, correct: 2, wrong: 1, squash: 2, clear: 4, gameover: 4 } as const;
    for (const [name, n] of Object.entries(expected) as [keyof typeof expected, number][]) {
      const before = FakeCtx.starts;
      play(name);
      expect(FakeCtx.starts - before).toBe(n);
    }
    expect(FakeCtx.made).toBe(1);
  });

  it('plays the battle sounds with the right mix of oscillators and noise', async () => {
    vi.stubGlobal('AudioContext', FakeCtx);
    const { play } = await load();
    const count = (name: 'slash' | 'strike' | 'win' | 'lose') => {
      const o = FakeCtx.oscs;
      const s = FakeCtx.sources;
      play(name);
      return { oscs: FakeCtx.oscs - o, sources: FakeCtx.sources - s };
    };
    const slash = count('slash');
    expect(slash.sources).toBe(1);
    expect(slash.oscs).toBeGreaterThanOrEqual(1);
    const strike = count('strike');
    expect(strike.sources).toBeGreaterThanOrEqual(1);
    expect(strike.oscs).toBeGreaterThanOrEqual(1);
    expect(count('win').oscs).toBeGreaterThanOrEqual(5);
    expect(count('lose').oscs).toBeGreaterThanOrEqual(4);
  });

  it('creates nothing for the battle sounds while muted', async () => {
    vi.stubGlobal('AudioContext', FakeCtx);
    const { play, setMuted } = await load();
    setMuted(true);
    for (const n of ['slash', 'strike', 'win', 'lose'] as const) play(n);
    expect(FakeCtx.made).toBe(0);
    expect(FakeCtx.oscs).toBe(0);
    expect(FakeCtx.sources).toBe(0);
  });

  it('stays silent and never throws without Web Audio', async () => {
    vi.stubGlobal('AudioContext', undefined);
    const { play } = await load();
    expect(() => play('clear')).not.toThrow();
  });

  it('keeps working when storage is blocked', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const { isMuted, setMuted } = await load();
    expect(isMuted()).toBe(false);
    setMuted(true);
    expect(isMuted()).toBe(true);
  });

  it('keeps the newest choice when storage reads work but writes fail', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockReturnValue('off');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const { isMuted, setMuted } = await load();
    expect(isMuted()).toBe(true);
    setMuted(false);
    expect(isMuted()).toBe(false);
  });

  it('tells subscribers, until they unsubscribe', async () => {
    const { setMuted, subscribeMuted } = await load();
    const fn = vi.fn();
    const off = subscribeMuted(fn);
    setMuted(true);
    expect(fn).toHaveBeenCalledWith(true);
    off();
    setMuted(false);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
