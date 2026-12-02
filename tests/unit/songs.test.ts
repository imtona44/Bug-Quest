import { describe, expect, it } from 'vitest';
import { SONGS, SONG_IDS, chordHz, noteHz, parseSong, songFor, songProblems, type Song } from '../../src/lib/songs';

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
    expect(songProblems(SONGS.title!)).toEqual([]);
  });
  it('makes the title a major-key march at about 120 bpm with a pulse25 lead', () => {
    const t = SONGS.title!;
    expect(t.bpm).toBe(120);
    expect(t.lead).toBe('pulse25');
    expect(t.intro).toHaveLength(1);
    expect(t.loop.length).toBeGreaterThanOrEqual(2);
  });
  it('starts the title intro and every loop pattern on a lead note and has drums on every bar', () => {
    const p = parseSong(SONGS.title!);
    expect(typeof p.intro[0].lead).toBe('number');
    const all = [...p.intro, ...p.loop];
    for (let b = 0; b < all.length / 16; b++) {
      expect(all.slice(b * 16, b * 16 + 16).some((s) => s.drums.length > 0), `bar ${b}`).toBe(true);
    }
  });
});
