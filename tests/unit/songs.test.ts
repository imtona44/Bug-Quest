import { describe, expect, it } from 'vitest';
import { SONGS, SONG_IDS, chordHz, noteHz, parseSong, songFor, songProblems, type Song, type SongId, type Step } from '../../src/lib/songs';

const bar = (n: number) => Array(n).fill('.').join(' ');
/** A valid song with `bars` bars in one loop pattern. */
function tiny(bars: number, over: Partial<Song> = {}): Song {
  const n = bars * 16;
  return { id: 'title', title: 'Tiny', bpm: 120, lead: 'pulse25', loop: [{ lead: bar(n), bass: bar(n), drums: bar(n) }], ...over };
}

describe('noteHz', () => {
  it('is equal temperament around A4 = 440', () => {
    expect(noteHz('A4')).toBe(440);
    expect(noteHz('C5')).toBeCloseTo(523.25, 2);
    expect(noteHz('A5')).toBeCloseTo(880, 6);
  });
  it('treats flats and sharps as the same pitch', () => {
    expect(noteHz('Bb3')).toBe(noteHz('A#3'));
  });
  it('throws on a bad note', () => {
    expect(() => noteHz('H4')).toThrow();
    expect(() => noteHz('C')).toThrow();
  });
});

describe('chordHz', () => {
  it('stacks a triad above an octave-4 root', () => {
    expect(chordHz('Am')).toEqual([noteHz('A4'), noteHz('C5'), noteHz('E5')]);
    expect(chordHz('C')).toEqual([noteHz('C4'), noteHz('E4'), noteHz('G4')]);
  });
  it('knows the seven qualities', () => {
    expect(chordHz('G7')).toHaveLength(4);
    expect(chordHz('Dm7')).toHaveLength(4);
    expect(chordHz('Fmaj7')).toHaveLength(4);
    expect(chordHz('Bdim')).toHaveLength(3);
    expect(chordHz('Dsus4')).toEqual([noteHz('D4'), noteHz('G4'), noteHz('A4')]);
    expect(chordHz('F#m')).toHaveLength(3);
  });
  it('puts the root in another octave with @', () => {
    expect(chordHz('Am@3')).toEqual([noteHz('A3'), noteHz('C4'), noteHz('E4')]);
    expect(chordHz('Bb7@3')).toEqual([noteHz('Bb3'), noteHz('D4'), noteHz('F4'), noteHz('Ab4')]);
    expect(chordHz('C@4')).toEqual(chordHz('C'));
  });
  it('throws on a bad chord', () => {
    expect(() => chordHz('Hm')).toThrow();
    expect(() => chordHz('Cxyz')).toThrow();
  });
});

describe('parseSong', () => {
  it('turns tokens into steps', () => {
    const holds = Array(15).fill('-').join(' ');
    const s = parseSong(tiny(1, { loop: [{ lead: 'A4 - . ' + bar(13), harmony: 'Am ' + holds, bass: 'A2 ' + holds, drums: 'kh . s . ' + bar(12) }] }));
    expect(s.intro).toEqual([]);
    expect(s.loop).toHaveLength(16);
    expect(s.loop[0]).toEqual({ lead: 440, harmony: chordHz('Am'), bass: noteHz('A2'), drums: ['k', 'h'] });
    expect(s.loop[1].lead).toBe('hold');
    expect(s.loop[1].harmony).toBe('hold');
    expect(s.loop[2].lead).toBeNull();
    expect(s.loop[2].drums).toEqual(['s']);
    expect(s.loop[2].harmony).toBe('hold');
  });
  it('plays a plain harmony note as one tone, and a missing harmony as rests', () => {
    const song = tiny(1);
    song.loop[0].harmony = 'C4 ' + Array(15).fill('-').join(' ');
    expect(parseSong(song).loop[0].harmony).toEqual([noteHz('C4')]);
    expect(parseSong(tiny(1)).loop[0].harmony).toBeNull();
  });
  it('throws on a bad token', () => {
    const song = tiny(1);
    song.loop[0].lead = 'H4 ' + Array(15).fill('.').join(' ');
    expect(() => parseSong(song)).toThrow();
    const d = tiny(1);
    d.loop[0].drums = 'x ' + Array(15).fill('.').join(' ');
    expect(() => parseSong(d)).toThrow();
  });
  it('throws when the lanes have unequal lengths', () => {
    const song = tiny(1);
    song.loop[0].bass = bar(15);
    expect(() => parseSong(song)).toThrow();
  });
});

describe('songProblems', () => {
  it('accepts a valid 16-bar song', () => {
    expect(songProblems(tiny(16))).toEqual([]);
  });
  it('reports a bpm out of range', () => {
    expect(songProblems(tiny(16, { bpm: 60 })).join('|')).toMatch(/bpm/);
    expect(songProblems(tiny(16, { bpm: 171 })).join('|')).toMatch(/bpm/);
  });
  it('reports a pattern that is not a whole number of bars', () => {
    const s = tiny(16);
    s.loop[0] = { lead: bar(15), bass: bar(15), drums: bar(15) };
    expect(songProblems(s).join('|')).toMatch(/15 steps/);
  });
  it('reports a song shorter than 16 bars', () => {
    expect(songProblems(tiny(8)).join('|')).toMatch(/8 bars/);
  });
  it('reports a bad swing and a bad token without throwing', () => {
    expect(songProblems(tiny(16, { swing: 0.5 })).join('|')).toMatch(/swing/);
    const s = tiny(16);
    s.loop[0].lead = 'H4 ' + bar(255);
    expect(songProblems(s).length).toBeGreaterThan(0);
  });
});

describe('the song table', () => {
  it('lists all 13 ids in order', () => {
    expect(SONG_IDS).toEqual([
      'title', 'basics', 'client-side', 'injection', 'server-side', 'logic', 'method',
      'boss-basics', 'boss-client-side', 'boss-injection', 'boss-server-side', 'boss-logic', 'boss-method',
    ]);
  });
  it('falls back to the title for an unknown or missing id', () => {
    expect(songFor('nope')).toBe(SONGS.title);
    expect(songFor(undefined)).toBe(SONGS.title);
    expect(songFor('constructor')).toBe(SONGS.title);
    expect(songFor('title')).toBe(SONGS.title);
  });
  it('has a title song with nothing wrong with it', () => {
    expect(songProblems(SONGS.title)).toEqual([]);
  });
  it('makes the title a major-key march at about 120 bpm with a pulse25 lead', () => {
    const t = SONGS.title;
    expect(t.bpm).toBe(120);
    expect(t.lead).toBe('pulse25');
    expect(t.intro).toHaveLength(1);
    expect(t.loop.length).toBeGreaterThanOrEqual(2);
  });
  it('starts the title intro and every loop pattern on a lead note and has drums on every bar', () => {
    const p = parseSong(SONGS.title);
    expect(typeof p.intro[0].lead).toBe('number');
    const all = [...p.intro, ...p.loop];
    for (let b = 0; b < all.length / 16; b++) {
      expect(all.slice(b * 16, b * 16 + 16).some((s) => s.drums.length > 0), `bar ${b}`).toBe(true);
    }
  });
});

const WORLDS = ['basics', 'client-side', 'injection', 'server-side', 'logic', 'method'] as const;
const STEPS = 16;
const barsOf = (steps: Step[]) => Array.from({ length: steps.length / STEPS }, (_, b) => steps.slice(b * STEPS, b * STEPS + STEPS));
/** Loop bars of a song: A is the first eight, B the next eight. */
function loopBars(id: SongId) {
  return barsOf(parseSong(SONGS[id]).loop);
}
const onsets = (bar: Step[], lane: 'lead' | 'bass') => bar.flatMap((s, i) => (typeof s[lane] === 'number' ? [i] : []));
const leadNums = (steps: Step[]) => steps.flatMap((s) => (typeof s.lead === 'number' ? [s.lead] : []));
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

describe('the 13 songs', () => {
  it.each(SONG_IDS)('%s has nothing wrong with it', (id) => {
    expect(songProblems(SONGS[id])).toEqual([]);
    expect(SONGS[id].id).toBe(id);
  });

  it.each(SONG_IDS)('%s is at least 16 bars, with a loop of A and B and drums on every bar', (id) => {
    const p = parseSong(SONGS[id]);
    expect((p.intro.length + p.loop.length) / STEPS).toBeGreaterThanOrEqual(16);
    expect(p.loop.length / STEPS).toBeGreaterThanOrEqual(16);
    for (const [name, steps] of [['intro', p.intro], ['loop', p.loop]] as const) {
      barsOf(steps).forEach((b, i) => expect(b.some((s) => s.drums.length > 0), `${name} bar ${i}`).toBe(true));
    }
  });

  it('gives each song an intro of one or two bars', () => {
    for (const id of SONG_IDS) {
      const n = parseSong(SONGS[id]).intro.length / STEPS;
      expect(n, id).toBeGreaterThanOrEqual(1);
      expect(n, id).toBeLessThanOrEqual(2);
    }
  });

  it('uses the lead voice and the tempo each world is meant to have', () => {
    expect(SONGS.basics.lead).toBe('pulse12');
    expect(SONGS['client-side'].lead).toBe('pulse50');
    expect(SONGS['client-side'].swing).toBe(0.2);
    expect(SONGS.injection.lead).toBe('pulse25');
    expect(SONGS['server-side'].lead).toBe('pulse12');
    expect(SONGS.logic.lead).toBe('pulse50');
    expect(SONGS.method.lead).toBe('triangle');
    const near: Record<string, number> = { basics: 112, 'client-side': 124, injection: 138, 'server-side': 126, logic: 116, method: 104 };
    for (const w of WORLDS) expect(SONGS[w].bpm, w).toBe(near[w]);
  });

  it('plays every boss 20 to 35 bpm faster than its world', () => {
    for (const w of WORLDS) {
      const d = SONGS[`boss-${w}`].bpm - SONGS[w].bpm;
      expect(d, w).toBeGreaterThanOrEqual(20);
      expect(d, w).toBeLessThanOrEqual(35);
    }
  });

  it('quotes the world hook in the boss: the same rhythm over the first 32 loop lead steps, other notes', () => {
    for (const w of WORLDS) {
      const world = parseSong(SONGS[w]).loop.slice(0, 32);
      const boss = parseSong(SONGS[`boss-${w}`]).loop.slice(0, 32);
      expect(onsets(boss, 'lead'), w).toEqual(onsets(world, 'lead'));
      expect(leadNums(boss), w).not.toEqual(leadNums(world));
    }
  });

  it('puts a kick on every beat of every boss bar', () => {
    for (const w of WORLDS) {
      const p = parseSong(SONGS[`boss-${w}`]);
      [...barsOf(p.intro), ...barsOf(p.loop)].forEach((b, i) => {
        for (const beat of [0, 4, 8, 12]) expect(b[beat].drums, `${w} bar ${i} beat ${beat / 4}`).toContain('k');
      });
    }
  });

  it('has a boss chorus that climbs: its second half sits higher than its first', () => {
    for (const w of WORLDS) {
      const b = loopBars(`boss-${w}`).slice(8);
      expect(mean(leadNums(b.slice(4).flat(2))), w).toBeGreaterThan(mean(leadNums(b.slice(0, 4).flat(2))));
    }
  });

  it('puts the chorus above the verse in every song', () => {
    for (const id of SONG_IDS) {
      const bars = loopBars(id);
      const a = leadNums(bars.slice(0, 8).flat());
      const b = leadNums(bars.slice(8, 16).flat());
      expect(Math.max(...b), id).toBeGreaterThan(Math.max(...a));
      expect(mean(b), id).toBeGreaterThan(mean(a));
    }
  });

  it('gives the chorus rhythms that the verse does not have', () => {
    for (const id of SONG_IDS) {
      const bars = loopBars(id);
      const verse = new Set(bars.slice(0, 8).map((b) => onsets(b, 'lead').join()));
      const fresh = bars.slice(8, 16).filter((b) => !verse.has(onsets(b, 'lead').join()));
      expect(fresh.length, id).toBeGreaterThanOrEqual(6);
    }
  });

  it('answers the lead with the harmony in at least two verse bars: the lead holds or rests, the harmony plays plain notes', () => {
    for (const id of SONG_IDS) {
      const answers = loopBars(id).slice(0, 8).filter((b) => {
        const plain = b.filter((s) => Array.isArray(s.harmony) && s.harmony.length === 1).length;
        return onsets(b, 'lead').length <= 1 && plain >= 3;
      });
      expect(answers.length, id).toBeGreaterThanOrEqual(2);
    }
  });

  it('keeps the harmony well below the lead', () => {
    for (const id of SONG_IDS) {
      const loop = parseSong(SONGS[id]).loop;
      const harm = loop.flatMap((s) => (Array.isArray(s.harmony) ? [mean(s.harmony)] : []));
      expect(mean(harm) / mean(leadNums(loop)), id).toBeLessThan(0.7);
    }
  });

  it('closes the loop smoothly: the last lead note is within an octave of the first', () => {
    for (const id of SONG_IDS) {
      const n = leadNums(parseSong(SONGS[id]).loop);
      const [first, last] = [n[0], n[n.length - 1]];
      expect(Math.max(first, last) / Math.min(first, last), id).toBeLessThanOrEqual(2);
    }
  });

  it('starts every bass bar on a note, so the root lands on beat 1', () => {
    for (const id of SONG_IDS) {
      const p = parseSong(SONGS[id]);
      [...barsOf(p.intro), ...barsOf(p.loop)].forEach((b, i) => expect(typeof b[0].bass, `${id} bar ${i}`).toBe('number'));
    }
  });

  it('moves the bass: no bar of the loop holds one note for the whole bar', () => {
    for (const id of SONG_IDS) {
      loopBars(id).forEach((b, i) => expect(onsets(b, 'bass').length, `${id} bar ${i}`).toBeGreaterThanOrEqual(2));
    }
  });

  it('plays the server-side harmony as a note on every step', () => {
    for (const id of ['server-side', 'boss-server-side'] as const) {
      const p = parseSong(SONGS[id]);
      for (const s of [...p.intro, ...p.loop]) expect(Array.isArray(s.harmony), id).toBe(true);
    }
  });
  it('never puts a bass note a semitone from a tone of the chord sounding with it', () => {
    for (const id of SONG_IDS) {
      const p = parseSong(SONGS[id]);
      for (const [name, steps] of [['intro', p.intro], ['loop', p.loop]] as const) {
        let chord: number[] = [];
        steps.forEach((s, i) => {
          if (Array.isArray(s.harmony)) chord = s.harmony;
          else if (s.harmony === null) chord = [];
          if (typeof s.bass !== 'number') return;
          const bassMidi = 69 + 12 * Math.log2(s.bass / 440);
          for (const h of chord) {
            const d = (((69 + 12 * Math.log2(h / 440) - bassMidi) % 12) + 12) % 12;
            expect([1, 11].includes(Math.round(d)), `${id} ${name} step ${i}`).toBe(false);
          }
        });
      }
    }
  });

  it('never doubles the lead in unison with a harmony note in a boss chorus', () => {
    for (const w of WORLDS) {
      const steps = parseSong(SONGS[`boss-${w}`]).loop.slice(128);
      let chord: number[] = [];
      let lead = 0;
      steps.forEach((s, i) => {
        if (Array.isArray(s.harmony)) chord = s.harmony;
        if (typeof s.lead === 'number') lead = s.lead;
        if (s.lead === null) lead = 0;
        if (typeof s.lead === 'number') {
          const unison = chord.filter((h) => Math.abs(Math.log2(h / lead)) < 0.01).length;
          expect(unison, `boss-${w} chorus step ${i}`).toBe(0);
        }
      });
    }
  });

  it('gives every boss chorus at least three different bar rhythms', () => {
    for (const w of WORLDS) {
      const bars = loopBars(`boss-${w}`).slice(8);
      expect(new Set(bars.map((b) => onsets(b, 'lead').join())).size, w).toBeGreaterThanOrEqual(3);
    }
  });
});
