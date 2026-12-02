import { TRACK_IDS, type TrackId } from './tracks';

export type SongId = 'title' | TrackId | `boss-${TrackId}`;
export const SONG_IDS: SongId[] = ['title', ...TRACK_IDS, ...TRACK_IDS.map((t) => `boss-${t}` as const)];

export type Voice = 'pulse12' | 'pulse25' | 'pulse50' | 'triangle';

export interface Pattern {
  /** One token per 16th-note step, space-separated: a note like "C5" or "F#4", "-" to hold, "." for a rest. */
  lead: string;
  /** Chord tokens like "Am", "C", "G7", "Fmaj7" (arpeggiated; "Am@3" puts the root in octave 3) or plain notes, plus "-" and ".". Optional. */
  harmony?: string;
  bass: string;
  /** "k" kick, "s" snare, "h" closed hat, "o" open hat, "." nothing. Several hits at once are joined, e.g. "kh". */
  drums: string;
}

export interface Song {
  id: SongId;
  title: string;
  /** 80-170. */
  bpm: number;
  /** 0-0.3: odd 16ths are delayed by swing x one 16th. */
  swing?: number;
  lead: Voice;
  /** Played once. */
  intro?: Pattern[];
  /** Played in order, then repeated forever. */
  loop: Pattern[];
}

export interface Step {
  lead: number | 'hold' | null;
  harmony: number[] | 'hold' | null;
  bass: number | 'hold' | null;
  drums: ('k' | 's' | 'h' | 'o')[];
}

const STEPS_PER_BAR = 16;
const SEMI: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const QUALITY: Record<string, number[]> = {
  '': [0, 4, 7],
  maj: [0, 4, 7],
  m: [0, 3, 7],
  '7': [0, 4, 7, 10],
  m7: [0, 3, 7, 10],
  maj7: [0, 4, 7, 11],
  dim: [0, 3, 6],
  sus4: [0, 5, 7],
};

const midiHz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
const pitchClass = (letter: string, accidental: string) => SEMI[letter] + (accidental === '#' ? 1 : accidental === 'b' ? -1 : 0);

/** "A4" is 440 Hz; "C#5" and "Bb3" work; equal temperament. */
export function noteHz(token: string): number {
  const m = /^([A-G])([#b]?)(\d)$/.exec(token);
  if (!m) throw new Error(`Bad note "${token}"`);
  return midiHz(12 * (Number(m[3]) + 1) + pitchClass(m[1], m[2]));
}

const CHORD = /^([A-G])([#b]?)(maj7|m7|maj|m|7|dim|sus4)?(?:@(\d))?$/;

/** "Am" is A4, C5, E5. The root sits in octave 4 unless "@3" (or another digit) says otherwise, and the other tones stack upward. */
export function chordHz(token: string): number[] {
  const m = CHORD.exec(token);
  if (!m) throw new Error(`Bad chord "${token}"`);
  const root = 12 * (Number(m[4] ?? 4) + 1) + pitchClass(m[1], m[2]);
  return QUALITY[m[3] ?? ''].map((i) => midiHz(root + i));
}

function lane(text: string): string[] {
  const t = text.trim();
  return t === '' ? [] : t.split(/\s+/);
}

function single(token: string, parse: (t: string) => number): number | 'hold' | null {
  return token === '.' ? null : token === '-' ? 'hold' : parse(token);
}

function parsePattern(p: Pattern, where: string): Step[] {
  const lead = lane(p.lead);
  const bass = lane(p.bass);
  const drums = lane(p.drums);
  const n = lead.length;
  const harmony = p.harmony === undefined ? Array<string>(n).fill('.') : lane(p.harmony);
  if (n === 0) throw new Error(`${where}: empty pattern`);
  if (bass.length !== n || drums.length !== n || harmony.length !== n) {
    throw new Error(`${where}: lanes differ in length (lead ${n}, harmony ${harmony.length}, bass ${bass.length}, drums ${drums.length})`);
  }
  if (n % STEPS_PER_BAR !== 0) throw new Error(`${where}: ${n} steps is not a whole number of bars`);
  return lead.map((l, i) => {
    const h = harmony[i];
    const d = drums[i];
    if (d !== '.' && !/^[ksho]+$/.test(d)) throw new Error(`${where}: bad drum token "${d}" at step ${i}`);
    return {
      lead: single(l, noteHz),
      harmony: h === '.' ? null : h === '-' ? 'hold' : CHORD.test(h) ? chordHz(h) : [noteHz(h)],
      bass: single(bass[i], noteHz),
      drums: d === '.' ? [] : ([...d] as Step['drums']),
    };
  });
}

/** Turn a song into steps. Throws on a bad token, unequal lanes or a pattern that is not whole bars. */
export function parseSong(song: Song): { intro: Step[]; loop: Step[] } {
  const all = (ps: Pattern[] | undefined, name: string) => (ps ?? []).flatMap((p, i) => parsePattern(p, `${song.id} ${name}[${i}]`));
  return { intro: all(song.intro, 'intro'), loop: all(song.loop, 'loop') };
}

/** Everything wrong with a song, as sentences. An empty list means it is valid. */
export function songProblems(song: Song): string[] {
  const out: string[] = [];
  if (!(song.bpm >= 80 && song.bpm <= 170)) out.push(`bpm ${song.bpm} is outside 80-170`);
  if (song.swing !== undefined && !(song.swing >= 0 && song.swing <= 0.3)) out.push(`swing ${song.swing} is outside 0-0.3`);
  if (song.loop.length === 0) out.push('the loop is empty');
  try {
    const { intro, loop } = parseSong(song);
    const bars = (intro.length + loop.length) / STEPS_PER_BAR;
    if (bars < 16) out.push(`only ${bars} bars in total, need at least 16`);
  } catch (e) {
    out.push(e instanceof Error ? e.message : String(e));
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Writing helpers. A bar is 16 steps, so every lane is written one bar at a time in a short form:
// "G4*3" is G4 held for 3 steps, ".*2" is two rests, a bare token is one step. `bar` checks the count.
const sq = (s: string): string =>
  s
    .trim()
    .split(/\s+/)
    .flatMap((t) => {
      const m = /^(.+)\*(\d+)$/.exec(t);
      return m ? [m[1], ...Array<string>(Number(m[2]) - 1).fill(m[1] === '.' ? '.' : '-')] : [t];
    })
    .join(' ');

function bar(s: string): string {
  const t = sq(s);
  const n = t.split(' ').length;
  if (n !== 16) throw new Error(`a bar has ${n} steps, not 16: ${s}`);
  return t;
}

interface Part {
  lead: string[];
  bass: string[];
  drums: string[];
  harm?: string[];
}

/** One pattern from per-bar lanes. */
function pat(p: Part): Pattern {
  const n = p.lead.length;
  if (p.bass.length !== n || p.drums.length !== n || (p.harm && p.harm.length !== n)) throw new Error('pattern lanes have different bar counts');
  const join = (l: string[]) => l.map(bar).join(' ');
  return { lead: join(p.lead), harmony: p.harm && join(p.harm), bass: join(p.bass), drums: join(p.drums) };
}

const NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const midiOf = (note: string): number => {
  const m = /^([A-G])([#b]?)(\d)$/.exec(note)!;
  return 12 * (Number(m[3]) + 1) + pitchClass(m[1], m[2]);
};
/** A note a number of semitones away: tr("G2", 7) is "D3". */
const tr = (note: string, semis: number): string => {
  const m = midiOf(note) + semis;
  return `${NAMES[m % 12]}${Math.floor(m / 12) - 1}`;
};
const NOTE_TOKEN = /^([A-G][#b]?)(\d)(\*\d+)?$/;
/** Re-spell the notes of a lead lane: the same rhythm, other pitches. */
const respell = (s: string, f: (name: string, octave: string) => string): string =>
  s.split(/\s+/).map((t) => {
    const m = NOTE_TOKEN.exec(t);
    return m ? f(m[1], m[2]) + (m[3] ?? '') : t;
  }).join(' ');
/** Darker mode: swap pitch names, e.g. { B: 'Bb', E: 'Eb' } turns a major hook minor. */
const mode = (s: string, map: Record<string, string>): string => respell(s, (n, o) => (map[n] ?? n) + o);
/** Move a lead lane by semitones. */
const shift = (s: string, semis: number): string => respell(s, (n, o) => tr(`${n}${o}`, semis));

/** A chord struck on the downbeat and held for the bar; two strikes (beats 1 and 3); four strikes. */
const ch = (c: string) => `${c}*16`;
const ch2 = (c: string) => `${c}*8 ${c}*8`;
/** Eight notes of two steps each. */
const e8 = (notes: string) => notes.split(' ').map((n) => `${n}*2`).join(' ');
/** The answer to a climb: the top three notes of its chord held long (6-6-4), or after an eighth rest in another shape. */
const soar = (t: string[], shape = [6, 6, 4]) => (shape.length === 3 ? t.slice(1).map((n, i) => `${n}*${shape[i]}`) : ['.*2', ...t.slice(1).map((n, i) => `${n}*${shape[i + 1]}`)]).join(' ');
/** A sixteenth-note burst of a four-note arpeggio, then four eighths: the boss choruses' climb. */
const climb = (t: string[]) => [...t, ...t, t[1], t[2], t[3], t[2]].map((n, i) => (i < 8 ? n : `${n}*2`)).join(' ');
/** One note per step, cycling a shape over the notes: a mechanical arpeggio. */
const arp = (notes: string[], shape = [0, 1, 2, 1]) => Array.from({ length: 16 }, (_, i) => notes[shape[i % shape.length]]).join(' ');

// Bass lines. Each starts on the root, on beat 1.
/** Root and fifth, a quarter note each with a short gap. */
const bMarch = (r: string) => `${r}*2 .*2 ${tr(r, 7)}*2 .*2 ${r}*2 .*2 ${tr(r, 7)}*2 .*2`;
/** Eighth notes bouncing between the root and its octave. */
const bOct = (r: string) => Array<string>(4).fill(`${r}*2 ${tr(r, 12)}*2`).join(' ');
/** Root, third, fifth, then the nearest tone of this chord at least a whole step from the next root, so beat 4 never clashes with the held chord. */
const bWalk = (r: string, third: number, next: string) => {
  const root = midiOf(r);
  const n = midiOf(next);
  const near = [-12, 0, 12]
    .flatMap((o) => [0, third, 7].map((i) => root + i + o))
    .filter((m) => Math.abs(m - n) >= 2 && Math.abs(m - n) <= 5)
    .sort((a, b) => Math.abs(a - n) - Math.abs(b - n) || a - b)[0];
  return `${r}*4 ${tr(r, third)}*4 ${tr(r, 7)}*4 ${tr(r, near - root)}*4`;
};
/** A gallop: two eighths of root, a sixteenth pair, then the octave. */
const bGallop = (r: string) => Array<string>(2).fill(`${r}*2 ${r} ${r} ${tr(r, 12)}*2 ${r}*2`).join(' ');
/** A hopping line with the octave and fifth after the beat. */
const bBounce = (r: string) => `${r}*2 .*2 ${tr(r, 12)}*2 .*2 ${r}*2 .*2 ${tr(r, 7)}*2 .*2`;
/** Syncopated spy line. */
const bSpy = (r: string) => `${r}*3 .*1 ${r}*2 .*2 ${tr(r, 12)}*2 .*1 ${r}*1 ${tr(r, 7)}*2 .*2`;
/** A machine's pumping sixteenths. */
const bPump = (r: string) => `${r} ${r} . ${r} ${r} . ${r} . ${r} ${r} . ${r} ${r} . ${tr(r, 7)} .`;

// Drums, one token per step.
const ROCK = 'kh . h . sh . h . kh . h . sh . h .';
const ROCKB = 'kh . h . sh . h . kh . kh . sh . h h';
const CHOR = 'kh . h . sh . h . kh . kh . sh . h o';
const FILL = 'kh . h . sh . h . s . s . s s s s';
const HOP = 'kh . h . s . h . k . kh . sh . h .';
const HOPB = 'kh . h h sh . h . kh . h . sh . kh h';
const DRV = 'kh . h . sh . kh . kh . h . sh . kh .';
const DRVB = 'kh . h . sh . kh h kh . kh . sh . kh o';
const IND = 'kh . o . sh . o . kh . o . sh . o .';
const INDB = 'kh . kh . sh . o . kh . kh . sh . o h';
const SPY = 'kh . h . s . h h . k h . s . h .';
const SPYB = 'kh . h . s . h . . k h h s . h o';
const BK = 'kh . h . ksh . h . kh . h . ksh . h .';
const BKB = 'kh . kh . ksh . h h kh . kh . ksh . h h';
const BKD = 'kh h h h ksh h h h kh h h h ksh h h o';
const BFILL = 'kh . h . kh . s . ksh . s . ks s s s';
/** Eight verse bars alternating two grooves, and eight chorus bars ending on a fill. */
const verse = (a: string, b: string) => [a, b, a, b, a, b, a, b];
const chorus = (c: string, fill: string) => [c, c, c, c, c, c, c, fill];

// =============================================================================================
// Each song is: a 2-bar intro, then a loop of A (the verse, 8 bars) and B (the chorus, 8 bars).
// In A, bars 1-2 are the hook, bars 3-4 are the answer (the lead rests or holds while the harmony
// plays a short figure in plain notes), bars 5-6 bring the hook back with a new ending and bars 7-8
// lead on to B. B is higher and moves in longer or off-beat notes. Its last bar steps back down to
// the first note of A, so the loop closes smoothly.

// Title theme: C major heroic march, 120 bpm, pulse25. The hook is "G G C~ E E D C | D~ G G B D", answered by the harmony and returning in bar 5.
const TITLE_A = [
  'G4*3 G4 C5*4 E5*3 E5 D5*2 C5*2',
  'D5*8 G4*3 G4 B4*2 D5*2',
  'C5*8 .*8',
  '.*16',
  'G4*3 G4 C5*4 E5*3 E5 D5*2 C5*2',
  'D5*6 B4*2 G4*2 B4*2 D5*2 G5*2',
  'A4*3 A4 C5*4 F5*3 F5 E5*2 D5*2',
  'B4*3 B4 D5*4 G5*6 A5*2',
];
const TITLE: Song = {
  id: 'title',
  title: 'Bug Quest',
  bpm: 120,
  lead: 'pulse25',
  intro: [
    pat({
      lead: ['C5*3 .*1 C5 .*1 C5*2 E5*3 .*1 G5*4', 'G5*4 D5*4 B4*4 D5*2 .*2'],
      harm: [ch('C@3'), ch('G@3')],
      bass: [bMarch('C3'), bWalk('G2', 4, 'C3')],
      drums: [ROCK, FILL],
    }),
  ],
  loop: [
    pat({
      lead: TITLE_A,
      harm: [ch('C@3'), ch('G@3'), '.*8 A3*2 C4*2 E4*2 C4*2', 'F3*2 A3*2 C4*4 A3*2 C4*2 F4*4', ch('C@3'), ch('G@3'), ch('F@3'), ch('G@3')],
      bass: [bMarch('C3'), bWalk('G2', 4, 'A2'), bMarch('A2'), bWalk('F2', 4, 'C3'), bMarch('C3'), bWalk('G2', 4, 'F2'), bMarch('F2'), bWalk('G2', 4, 'F2')],
      drums: verse(ROCK, ROCKB),
    }),
    pat({
      lead: [
        'A5*6 C6*4 A5*2 F5*4',
        'B5*6 D6*4 B5*2 G5*4',
        '.*2 B5*4 E6*6 D6*2 B5*2',
        'C6*6 A5*4 E5*2 A5*2 C6*2',
        'D6*6 F6*4 D6*2 A5*4',
        'B5*6 D6*4 G6*6',
        'E6*6 G6*4 E6*2 C6*4',
        'D6*2 B5*2 G5*2 D5*2 B4*4 .*2 G4*2',
      ],
      harm: ['F@4', 'G@4', 'Em@4', 'Am@4', 'Dm@4', 'G@4', 'C@4', 'G@4'].map(ch2),
      bass: [bOct('F2'), bOct('G2'), bOct('E2'), bOct('A2'), bOct('D2'), bOct('G2'), bOct('C3'), bWalk('G2', 4, 'C3')],
      drums: chorus(CHOR, FILL),
    }),
  ],
};

// Start Here: G major, 112 bpm, pulse12 chime. The hook rises "D G B A G . D E | G A B D' B A" and is answered a step lower by the harmony.
const BASICS_A = [
  'D5*2 G5*2 B5*2 A5*2 G5*4 D5*2 E5*2',
  'G5*2 A5*2 B5*4 D6*4 B5*2 A5*2',
  'G5*8 .*8',
  '.*16',
  'D5*2 G5*2 B5*2 A5*2 G5*4 D5*2 E5*2',
  'G5*2 A5*2 B5*4 D6*2 E6*2 D6*4',
  'E5*2 G5*2 C6*4 B5*2 A5*2 G5*4',
  'F#5*2 A5*2 D6*4 C6*2 A5*2 F#5*2 D5*2',
];
const BASICS: Song = {
  id: 'basics',
  title: 'Curious Packets',
  bpm: 112,
  lead: 'pulse12',
  intro: [
    pat({
      lead: ['G5*2 B5*2 D6*4 B5*2 G5*2 D5*4', 'F#5*2 A5*2 D6*6 .*2 D5*4'],
      harm: [ch('G@4'), ch('D@4')],
      bass: [bOct('G2'), bWalk('D3', 4, 'G2')],
      drums: [ROCK, FILL],
    }),
  ],
  loop: [
    pat({
      lead: BASICS_A,
      harm: [ch('G@4'), ch('D@4'), '.*8 B4*2 A4*2 G4*2 E4*2', 'C4*2 E4*2 G4*4 E4*2 D4*2 C4*4', ch('G@4'), ch('D@4'), ch('C@4'), ch('D@4')],
      bass: [bOct('G2'), bWalk('D3', 4, 'E3'), bMarch('E3'), bWalk('C3', 4, 'G2'), bOct('G2'), bWalk('D3', 4, 'C3'), bOct('C3'), bWalk('D3', 4, 'C3')],
      drums: verse(ROCK, ROCKB),
    }),
    pat({
      lead: [
        '.*2 G5*4 C6*6 E6*4',
        '.*2 A5*4 D6*6 F#6*4',
        'G6*6 D6*4 B5*2 D6*4',
        'B5*4 E6*6 D6*2 B5*4',
        '.*2 G5*4 C6*4 E6*2 G6*4',
        '.*2 A5*4 D6*4 F#6*6',
        'G6*4 F#6*2 E6*2 D6*4 B5*4',
        'A5*4 F#5*4 A5*2 F#5*2 D5*4',
      ],
      harm: ['C@4', 'D@4', 'G@4', 'Em@4', 'C@4', 'D@4', 'G@4', 'D@4'].map(ch2),
      bass: [bOct('C3'), bOct('D3'), bOct('G2'), bOct('E3'), bOct('C3'), bOct('D3'), bOct('G2'), bWalk('D3', 4, 'G2')],
      drums: chorus(CHOR, FILL),
    }),
  ],
};

// Cookie Hop: F major, 124 bpm with swing, pulse50. The hook hops "A G F A C~ A F | D' C Bb A G~ F G" on dotted pairs.
const CLIENT_A = [
  'A5*3 G5 F5*3 A5 C6*4 A5*2 F5*2',
  'D6*3 C6 Bb5*3 A5 G5*4 F5*2 G5*2',
  'G5*4 .*12',
  '.*16',
  'A5*3 G5 F5*3 A5 C6*4 A5*2 F5*2',
  'D6*3 C6 Bb5*3 A5 G5*2 A5*2 Bb5*4',
  'C6*3 Bb5 A5*3 G5 A5*4 G5*2 E5*2',
  'G5*2 Bb5*2 C6*4 E6*4 D6*2 C6*2',
];
const CLIENT: Song = {
  id: 'client-side',
  title: 'Cookie Hop',
  bpm: 124,
  swing: 0.2,
  lead: 'pulse50',
  intro: [
    pat({
      lead: ['A5*3 G5 F5*3 A5 C6*8', 'D6*3 C6 Bb5*3 A5 C6*4 .*4'],
      harm: [ch('F@4'), ch('C@4')],
      bass: [bBounce('F2'), bWalk('C3', 4, 'F2')],
      drums: [HOP, FILL],
    }),
  ],
  loop: [
    pat({
      lead: CLIENT_A,
      harm: [ch('F@4'), ch('Bb@4'), '.*4 C4*2 E4*2 G4*2 E4*2 C4*4', 'A3*2 C4*2 F4*4 C4*2 A3*2 F3*4', ch('F@4'), ch('Bb@4'), ch('F@4'), ch('C7@4')],
      bass: [bBounce('F2'), bBounce('Bb2'), bBounce('C3'), bWalk('F2', 4, 'F2'), bBounce('F2'), bBounce('Bb2'), bBounce('F2'), bWalk('C3', 4, 'D3')],
      drums: verse(HOP, HOPB),
    }),
    pat({
      lead: [
        '.*2 A5*6 D6*4 F6*4',
        '.*2 Bb5*6 D6*4 C6*4',
        'A5*6 C6*6 F6*4',
        'E6*6 D6*2 C6*4 G5*4',
        '.*2 A5*6 D6*2 E6*2 F6*4',
        '.*2 D6*6 Bb5*2 D6*2 F6*4',
        'E6*6 D6*2 C6*2 Bb5*2 G5*4',
        'G5*2 Bb5*2 G5*2 E5*2 G5*4 A5*4',
      ],
      harm: ['Dm@4', 'Bb@4', 'F@4', 'C@4', 'Dm@4', 'Bb@4', 'C@4', 'C7@4'].map(ch2),
      bass: [bBounce('D3'), bBounce('Bb2'), bBounce('F2'), bBounce('C3'), bBounce('D3'), bBounce('Bb2'), bBounce('C3'), bWalk('C3', 4, 'F2')],
      drums: chorus(CHOR, FILL),
    }),
  ],
};

// Payload Rush: A minor, 138 bpm, pulse25 rock riff. The hook is "A C A . E D C | C A F . A C" over a gallop.
const INJECTION_A = [
  'A5*3 C6 A5*2 .*2 E6*4 D6*2 C6*2',
  'C6*3 A5 F5*2 .*2 A5*4 C6*4',
  'B5*8 .*8',
  '.*16',
  'A5*3 C6 A5*2 .*2 E6*4 D6*2 C6*2',
  'C6*3 A5 F5*2 .*2 A5*2 C6*2 E6*4',
  'D6*3 B5 G5*2 .*2 B5*4 D6*4',
  'E6*3 G#5 B5*2 .*2 G#5*2 B5*2 E6*4',
];
const INJECTION: Song = {
  id: 'injection',
  title: 'Payload Rush',
  bpm: 138,
  lead: 'pulse25',
  intro: [
    pat({
      lead: ['A5*2 A5*2 C6*2 A5*2 E6*8', 'D6*2 C6*2 B5*2 G#5*2 E5*4 .*2 A5*2'],
      harm: [ch('Am@4'), ch('E@4')],
      bass: [bGallop('A2'), bGallop('E2')],
      drums: [DRV, FILL],
    }),
  ],
  loop: [
    pat({
      lead: INJECTION_A,
      harm: [ch('Am@4'), ch('F@4'), '.*8 G4*2 B4*2 D5*2 B4*2', 'E4*2 G#4*2 B4*4 G#4*2 E4*2 B3*4', ch('Am@4'), ch('F@4'), ch('G@4'), ch('E@4')],
      bass: [bGallop('A2'), bGallop('F2'), bGallop('G2'), bWalk('E2', 4, 'A2'), bGallop('A2'), bGallop('F2'), bGallop('G2'), bWalk('E2', 4, 'F2')],
      drums: verse(DRV, DRVB),
    }),
    pat({
      lead: [
        'C6*6 F6*6 E6*4',
        'D6*6 G6*6 F6*4',
        'E6*8 C6*4 A5*4',
        '.*2 A5*4 C6*4 E6*6',
        'C6*6 F6*6 G6*4',
        'D6*4 G6*8 F6*4',
        'E6*6 G#5*2 B5*2 E6*6',
        'B5*4 G#5*4 E5*4 A5*4',
      ],
      harm: ['F@4', 'G@4', 'Am@4', 'Am@4', 'F@4', 'G@4', 'E@4', 'E@4'].map(ch2),
      bass: [bGallop('F2'), bGallop('G2'), bGallop('A2'), bGallop('A2'), bGallop('F2'), bGallop('G2'), bGallop('E2'), bGallop('E2')],
      drums: chorus(DRVB, FILL),
    }),
  ],
};

// Machine Room: E minor, 126 bpm, pulse12. The hook stutters "E E . . G G . . B~ A G | E E . . G G . . C~ B G"; the harmony arpeggiates on every step.
const SERVER_A = [
  'E5 E5 .*2 G5 G5 .*2 B5*4 A5*2 G5*2',
  'E5 E5 .*2 G5 G5 .*2 C6*4 B5*2 G5*2',
  'A5*6 .*10',
  '.*16',
  'E5 E5 .*2 G5 G5 .*2 B5*4 A5*2 G5*2',
  'E5 E5 .*2 G5 G5 .*2 C6*2 D6*2 E6*4',
  'A5 A5 .*2 C6 C6 .*2 E6*4 D6*2 C6*2',
  'B5 B5 .*2 D#6 D#6 .*2 F#6*4 E6*2 D#6*2',
];
const EM = ['E3', 'G3', 'B3'];
const SC = ['C4', 'E4', 'G4'];
const SAM = ['A3', 'C4', 'E4'];
const SB7 = ['B3', 'D#4', 'F#4', 'A4'];
const SERVER: Song = {
  id: 'server-side',
  title: 'Machine Room',
  bpm: 126,
  lead: 'pulse12',
  intro: [
    pat({
      lead: ['E5 E5 .*2 G5 G5 .*2 B5*8', 'E5 E5 .*2 G5 G5 .*2 B5*4 D#6*2 B5*2'],
      harm: [arp(EM), arp(SB7, [0, 1, 2, 3])],
      bass: [bPump('E2'), bPump('B2')],
      drums: [IND, FILL],
    }),
  ],
  loop: [
    pat({
      lead: SERVER_A,
      harm: [
        arp(EM), arp(SC),
        'A3 B3 C4 D4 E4 D4 C4 B3 A3 B3 C4 D4 E4 F4 E4 D4',
        'B3 B3 D#4 D#4 F#4 F#4 A4 A4 B4 A4 F#4 D#4 C#4 D#4 F#4 B3',
        arp(EM), arp(SC), arp(SAM), arp(SB7, [0, 1, 2, 3]),
      ],
      bass: [bPump('E2'), bPump('C3'), bPump('A2'), bPump('B2'), bPump('E2'), bPump('C3'), bPump('A2'), bPump('B2')],
      drums: verse(IND, INDB),
    }),
    pat({
      lead: [
        'G5*6 C6*6 E6*4',
        'A5*6 D6*6 F#6*4',
        'B5*8 G6*4 E6*4',
        '.*2 F#6*6 D#6*4 B5*4',
        'G5*6 C6*6 G6*4',
        'A5*6 D6*4 F#6*6',
        'E6*6 C6*2 A5*4 E5*4',
        'D#5*2 F#5*2 B5*4 F#5*2 D#5*2 B4*2 E5*2',
      ],
      harm: [
        arp(SC), arp(['D4', 'F#4', 'A4']), arp(['E4', 'G4', 'B4']), arp(SB7, [0, 1, 2, 3]),
        arp(SC), arp(['D4', 'F#4', 'A4']), arp(SAM), arp(SB7, [0, 1, 2, 3]),
      ],
      bass: [bPump('C3'), bPump('D3'), bPump('E2'), bPump('B2'), bPump('C3'), bPump('D3'), bPump('A2'), bPump('B2')],
      drums: chorus(INDB, FILL),
    }),
  ],
};

// Castle of Rules: D Dorian, 116 bpm, pulse50 march. The hook stomps "D D F A D' C A | G A B G E~ D" with the Dorian B in bar 2.
const LOGIC_A = [
  'D5*3 D5 F5*3 A5 D6*4 C6*2 A5*2',
  'G5*3 A5 B5*3 G5 E5*4 D5*4',
  'E5*8 .*8',
  '.*16',
  'D5*3 D5 F5*3 A5 D6*4 C6*2 A5*2',
  'G5*3 A5 B5*3 G5 E5*2 F5*2 G5*4',
  'E5*3 E5 G5*3 G5 C6*4 B5*2 A5*2',
  'A5*3 B5 C6*3 A5 E5*4 A5*2 B5*2',
];
const LOGIC: Song = {
  id: 'logic',
  title: 'Castle of Rules',
  bpm: 116,
  lead: 'pulse50',
  intro: [
    pat({
      lead: ['D5*3 D5 F5*3 A5 D6*8', 'G5*3 A5 B5*3 G5 E5*4 A5*4'],
      harm: [ch('Dm@4'), ch('G@4')],
      bass: [bMarch('D3'), bWalk('G2', 4, 'D3')],
      drums: [ROCK, FILL],
    }),
  ],
  loop: [
    pat({
      lead: LOGIC_A,
      harm: [ch('Dm@4'), ch('G@4'), '.*8 G4*2 E4*2 C4*2 E4*2', 'A3*2 C4*2 E4*4 C4*2 A3*2 E3*4', ch('Dm@4'), ch('G@4'), ch('C@4'), ch('Am@4')],
      bass: [bMarch('D3'), bMarch('G2'), bMarch('C3'), bWalk('A2', 3, 'D3'), bMarch('D3'), bMarch('G2'), bMarch('C3'), bWalk('A2', 3, 'G2')],
      drums: verse(ROCK, ROCKB),
    }),
    pat({
      lead: [
        'B5*6 D6*6 B5*4',
        'C6*6 E6*4 G6*2 E6*4',
        '.*2 F6*4 A5*4 D6*6',
        'C6*6 E6*6 A5*4',
        'B5*6 D6*6 G6*4',
        '.*2 C6*4 E6*4 G6*6',
        'A5*4 C6*4 E6*8',
        'D6*4 B5*4 G5*4 D5*4',
      ],
      harm: ['G@4', 'C@4', 'Dm@4', 'Am@4', 'G@4', 'C@4', 'Am@4', 'G@4'].map(ch2),
      bass: [bOct('G2'), bOct('C3'), bOct('D3'), bOct('A2'), bOct('G2'), bOct('C3'), bOct('A2'), bWalk('G2', 4, 'D3')],
      drums: chorus(CHOR, FILL),
    }),
  ],
};

// Quiet Recon: C minor, 104 bpm, triangle lead, spy groove. The hook tiptoes "C . Eb . G F Eb D | C . Eb . Ab G F Eb".
const METHOD_A = [
  'C5*2 .*2 Eb5*2 .*2 G5*3 F5 Eb5*2 D5*2',
  'C5*2 .*2 Eb5*2 .*2 Ab5*3 G5 F5*2 Eb5*2',
  'D5*5 .*11',
  '.*16',
  'C5*2 .*2 Eb5*2 .*2 G5*3 F5 Eb5*2 D5*2',
  'C5*2 .*2 Eb5*2 .*2 Ab5*2 Bb5*2 C6*4',
  'B4*2 .*2 D5*2 .*2 F5*3 G5 B5*4',
  'C6*2 .*2 G5*2 .*2 Eb5*3 D5 C5*4',
];
const METHOD: Song = {
  id: 'method',
  title: 'Quiet Recon',
  bpm: 104,
  lead: 'triangle',
  intro: [
    pat({
      lead: ['.*4 C5*2 .*2 Eb5*2 .*2 G5*4', 'D5*3 .*1 F5*3 .*1 G5*4 B4*2 C5*2'],
      harm: [ch('Cm7@4'), ch('G7@3')],
      bass: [bSpy('C3'), bSpy('G2')],
      drums: [SPY, FILL],
    }),
  ],
  loop: [
    pat({
      lead: METHOD_A,
      harm: [ch('Cm7@4'), ch('Fm7@3'), '.*6 G3*2 B3*2 D4*2 F4*2 D4*2', 'C4*2 Eb4*2 G4*2 Eb4*2 C4*4 G3*4', ch('Cm7@4'), ch('Fm7@3'), ch('G7@3'), ch('Cm7@4')],
      bass: [bSpy('C3'), bSpy('F2'), bSpy('G2'), bWalk('C3', 3, 'C3'), bSpy('C3'), bSpy('F2'), bSpy('G2'), bWalk('C3', 3, 'Ab2')],
      drums: verse(SPY, SPYB),
    }),
    pat({
      lead: [
        'Eb5*6 Ab5*6 C6*4',
        'Bb5*6 D6*6 F6*4',
        'Eb6*8 D6*4 C6*4',
        '.*2 B5*6 D6*4 G5*4',
        'Ab5*6 C6*6 Eb6*4',
        '.*2 G6*6 F6*4 D6*4',
        'Eb6*6 C6*4 G5*6',
        'D6*2 B5*2 G5*2 F5*2 D5*4 B4*2 C5*2',
      ],
      harm: ['Ab@3', 'Bb7@3', 'Cm7@4', 'G7@3', 'Fm7@3', 'G7@3', 'Cm7@4', 'G7@3'].map(ch2),
      bass: [bSpy('Ab2'), bSpy('Bb2'), bSpy('C3'), bSpy('G2'), bSpy('F2'), bSpy('G2'), bSpy('C3'), bWalk('G2', 4, 'C3')],
      drums: chorus(SPYB, FILL),
    }),
  ],
};

// ---------------------------------------------------------------------------------------------
// Bosses. Each plays its world's hook (same rhythm, darker notes) about 25 bpm faster, with a kick on
// every beat. The A answer bars and the B climb follow the same plan as the worlds, but B is a
// sixteenth-note burst that starts higher every bar.
const bossA = verse(BK, BKB);
const bossB = chorus(BKD, BFILL);

// Packet Storm: G minor, 140 bpm. The hook of Curious Packets with Bb and Eb.
const BASICS_DARK = { B: 'Bb', E: 'Eb' };
const BOSS_BASICS: Song = {
  id: 'boss-basics',
  title: 'Packet Storm',
  bpm: 140,
  lead: 'pulse12',
  intro: [
    pat({
      lead: ['G5*4 Bb5*4 D6*4 .*4', 'A5*4 F#5*4 D5*8'],
      harm: [ch('Gm@4'), ch('D@4')],
      bass: [bGallop('G2'), bGallop('D3')],
      drums: [BK, BFILL],
    }),
  ],
  loop: [
    pat({
      lead: [
        mode(BASICS_A[0], BASICS_DARK), mode(BASICS_A[1], BASICS_DARK),
        'Bb5*8 .*8', '.*16',
        mode(BASICS_A[4], BASICS_DARK), mode(BASICS_A[5], BASICS_DARK),
        e8('Eb5 G5 Bb5 G5 Eb5 G5 Bb5 Eb6'), e8('A5 D6 F#6 D6 A5 D6 F#6 A6'),
      ],
      harm: [ch('Gm@4'), ch('Bb@3'), '.*8 Bb4*2 G4*2 Eb4*2 G4*2', 'C4*2 Eb4*2 G4*4 Eb4*2 D4*2 C4*4', ch('Gm@4'), ch('Bb@3'), ch('Eb@4'), ch('D@4')],
      bass: [bGallop('G2'), bGallop('Bb2'), bGallop('Eb3'), bGallop('C3'), bGallop('G2'), bGallop('Bb2'), bGallop('Eb3'), bWalk('D3', 4, 'C3')],
      drums: bossA,
    }),
    pat({
      lead: [
        climb(['C5', 'Eb5', 'G5', 'C6']), soar(['C5', 'Eb5', 'Ab5', 'C6'], [2, 4, 6, 4]),
        climb(['D5', 'F5', 'Bb5', 'D6']), soar(['D5', 'F#5', 'A5', 'D6'], [2, 4, 6, 4]),
        climb(['G5', 'C6', 'Eb6', 'G6']), soar(['Ab5', 'C6', 'Eb6', 'Ab6'], [2, 4, 6, 4]),
        climb(['Bb5', 'D6', 'F6', 'Bb6']), e8('A5 F#5 D6 A5 F#5 A5 D5 D5'),
      ],
      harm: ['Cm@4', 'Ab@3', 'Bb@3', 'D@4', 'Cm@4', 'Ab@3', 'Bb@3', 'D@4'].map(ch2),
      bass: [bGallop('C3'), bGallop('Ab2'), bGallop('Bb2'), bGallop('D3'), bGallop('C3'), bGallop('Ab2'), bGallop('Bb2'), bWalk('D3', 4, 'G2')],
      drums: bossB,
    }),
  ],
};

// Cookie Crumbler: F minor, 152 bpm, straight. The hop of Cookie Hop with Ab and Db.
const CLIENT_DARK = { A: 'Ab', D: 'Db' };
const BOSS_CLIENT: Song = {
  id: 'boss-client-side',
  title: 'Cookie Crumbler',
  bpm: 152,
  lead: 'pulse50',
  intro: [
    pat({
      lead: ['F5*4 Ab5*4 C6*4 .*4', 'Db6*4 C6*4 Bb5*4 Ab5*4'],
      harm: [ch('Fm@4'), ch('C@4')],
      bass: [bGallop('F2'), bGallop('C3')],
      drums: [BK, BFILL],
    }),
  ],
  loop: [
    pat({
      lead: [
        mode(CLIENT_A[0], CLIENT_DARK), mode(CLIENT_A[1], CLIENT_DARK),
        'G5*8 .*8', '.*16',
        mode(CLIENT_A[4], CLIENT_DARK), mode(CLIENT_A[5], CLIENT_DARK),
        e8('Bb5 Db6 F6 Db6 Bb5 Db6 F6 Ab6'), e8('C6 E6 G6 F6 E6 C6 G5 E5'),
      ],
      harm: [ch('Fm@4'), ch('Eb@4'), '.*8 C4*2 E4*2 G4*2 E4*2', 'F3*2 Ab3*2 C4*4 Ab3*2 C4*2 F4*4', ch('Fm@4'), ch('Eb@4'), ch('Bbm@4'), ch('C@4')],
      bass: [bGallop('F2'), bGallop('Eb3'), bGallop('C3'), bWalk('F2', 3, 'F2'), bGallop('F2'), bGallop('Eb3'), bGallop('Bb2'), bWalk('C3', 4, 'Db3')],
      drums: bossA,
    }),
    pat({
      lead: [
        climb(['Db5', 'F5', 'Ab5', 'Db6']), soar(['Eb5', 'G5', 'Bb5', 'Eb6'], [2, 6, 4, 4]),
        climb(['F5', 'Ab5', 'C6', 'F6']), soar(['G5', 'C6', 'E6', 'G6'], [2, 6, 4, 4]),
        climb(['Ab5', 'Db6', 'F6', 'Ab6']), soar(['Bb5', 'Eb6', 'G6', 'Bb6'], [2, 6, 4, 4]),
        climb(['C6', 'F6', 'Ab6', 'F6']), e8('E6 C6 G5 E5 G5 C6 E6 G5'),
      ],
      harm: ['Db@4', 'Eb@4', 'Fm@4', 'C@4', 'Db@4', 'Eb@4', 'Fm@4', 'C@4'].map(ch2),
      bass: [bGallop('Db3'), bGallop('Eb3'), bGallop('F2'), bGallop('C3'), bGallop('Db3'), bGallop('Eb3'), bGallop('F2'), bWalk('C3', 4, 'F2')],
      drums: bossB,
    }),
  ],
};

// Payload Overdrive: Bb minor, 164 bpm. The riff of Payload Rush a half step up.
const BOSS_INJECTION: Song = {
  id: 'boss-injection',
  title: 'Payload Overdrive',
  bpm: 164,
  lead: 'pulse25',
  intro: [
    pat({
      lead: ['Bb5*2 Bb5*2 Db6*2 Bb5*2 F6*8', 'Eb6*2 Db6*2 C6*2 A5*2 F5*4 .*2 Bb5*2'],
      harm: [ch('Bbm@4'), ch('F@4')],
      bass: [bGallop('Bb2'), bGallop('F2')],
      drums: [BK, BFILL],
    }),
  ],
  loop: [
    pat({
      lead: [
        shift(INJECTION_A[0], 1), shift(INJECTION_A[1], 1),
        'Eb6*8 .*8', '.*16',
        shift(INJECTION_A[4], 1), shift(INJECTION_A[5], 1),
        e8('Ab5 C6 Eb6 C6 Ab5 C6 Eb6 Ab6'), e8('A5 C6 F6 C6 A5 C6 F6 A6'),
      ],
      harm: [ch('Bbm@4'), ch('Gb@4'), '.*8 Ab4*2 C5*2 Eb5*2 C5*2', 'F4*2 A4*2 C5*4 A4*2 G4*2 F4*4', ch('Bbm@4'), ch('Gb@4'), ch('Ab@4'), ch('F@4')],
      bass: [bGallop('Bb2'), bGallop('Gb2'), bGallop('Ab2'), bGallop('F2'), bGallop('Bb2'), bGallop('Gb2'), bGallop('Ab2'), bWalk('F2', 4, 'Gb2')],
      drums: bossA,
    }),
    pat({
      lead: [
        climb(['Db5', 'Gb5', 'Bb5', 'Db6']), soar(['Eb5', 'Ab5', 'C6', 'Eb6']),
        climb(['F5', 'Bb5', 'Db6', 'F6']), soar(['A5', 'C6', 'F6', 'A6']),
        climb(['Bb5', 'Db6', 'Gb6', 'Bb6']), soar(['C6', 'Eb6', 'Ab6', 'Eb6']),
        climb(['Db6', 'F6', 'Bb6', 'F6']), e8('A5 C6 F6 C6 A5 F5 A5 Bb5'),
      ],
      harm: ['Gb@3', 'Ab@3', 'Bbm@3', 'F@4', 'Gb@3', 'Ab@3', 'Bbm@3', 'F@4'].map(ch2),
      bass: [bGallop('Gb2'), bGallop('Ab2'), bGallop('Bb2'), bGallop('F2'), bGallop('Gb2'), bGallop('Ab2'), bGallop('Bb2'), bGallop('F2')],
      drums: bossB,
    }),
  ],
};

// Machine Meltdown: F minor, 150 bpm. The stutter of Machine Room a half step up, with the arpeggios still on every step.
const FM = ['F3', 'Ab3', 'C4'];
const DB = ['Db4', 'F4', 'Ab4'];
const BBM = ['Bb3', 'Db4', 'F4'];
const C7 = ['C4', 'E4', 'G4', 'Bb4'];
const EB = ['Eb4', 'G4', 'Bb4'];
const BOSS_SERVER: Song = {
  id: 'boss-server-side',
  title: 'Machine Meltdown',
  bpm: 150,
  lead: 'pulse12',
  intro: [
    pat({
      lead: ['F5 F5 .*2 Ab5 Ab5 .*2 C6*8', 'F5 F5 .*2 Ab5 Ab5 .*2 C6*4 E6*2 C6*2'],
      harm: [arp(FM), arp(C7, [0, 1, 2, 3])],
      bass: [bPump('F2'), bPump('C3')],
      drums: [BK, BFILL],
    }),
  ],
  loop: [
    pat({
      lead: [
        shift(SERVER_A[0], 1), shift(SERVER_A[1], 1),
        'Db6*6 .*10', '.*16',
        shift(SERVER_A[4], 1), shift(SERVER_A[5], 1),
        e8('Bb5 Db6 F6 Db6 Bb5 Db6 F6 Ab6'), e8('C6 E6 G6 F6 E6 C6 G5 E5'),
      ],
      harm: [
        arp(FM), arp(DB),
        'Bb3 C4 Db4 Eb4 F4 Eb4 Db4 C4 Bb3 C4 Db4 Eb4 F4 Gb4 F4 Eb4',
        'C4 C4 E4 E4 G4 G4 Bb4 Bb4 C5 Bb4 G4 E4 D4 E4 G4 C4',
        arp(FM), arp(DB), arp(BBM), arp(C7, [0, 1, 2, 3]),
      ],
      bass: [bPump('F2'), bPump('Db3'), bPump('Bb2'), bPump('C3'), bPump('F2'), bPump('Db3'), bPump('Bb2'), bPump('C3')],
      drums: bossA,
    }),
    pat({
      lead: [
        climb(['Db5', 'F5', 'Ab5', 'Db6']), soar(['Eb5', 'G5', 'Bb5', 'Eb6']),
        climb(['F5', 'Ab5', 'C6', 'F6']), soar(['G5', 'Bb5', 'C6', 'E6']),
        climb(['Ab5', 'Db6', 'F6', 'Ab6']), soar(['Bb5', 'Eb6', 'G6', 'Bb6']),
        climb(['Db6', 'F6', 'Bb6', 'F6']), e8('E6 C6 Bb5 G5 E5 G5 Bb5 F5'),
      ],
      harm: [arp(DB), arp(EB), arp(FM), arp(C7, [0, 1, 2, 3]), arp(DB), arp(EB), arp(BBM), arp(C7, [0, 1, 2, 3])],
      bass: [bPump('Db3'), bPump('Eb3'), bPump('F2'), bPump('C3'), bPump('Db3'), bPump('Eb3'), bPump('Bb2'), bPump('C3')],
      drums: bossB,
    }),
  ],
};

// Rule Breaker: D Phrygian, 140 bpm. The stomp of Castle of Rules with Bb and Eb.
const LOGIC_DARK = { B: 'Bb', E: 'Eb' };
const BOSS_LOGIC: Song = {
  id: 'boss-logic',
  title: 'Rule Breaker',
  bpm: 140,
  lead: 'pulse50',
  intro: [
    pat({
      lead: ['D5*3 D5 F5*3 F5 A5*8', 'G5*3 G5 Bb5*3 Bb5 A5*4 D5*4'],
      harm: [ch('Dm@4'), ch('A@4')],
      bass: [bGallop('D3'), bGallop('A2')],
      drums: [BK, BFILL],
    }),
  ],
  loop: [
    pat({
      lead: [
        mode(LOGIC_A[0], LOGIC_DARK), mode(LOGIC_A[1], LOGIC_DARK),
        'G5*8 .*8', '.*16',
        mode(LOGIC_A[4], LOGIC_DARK), mode(LOGIC_A[5], LOGIC_DARK),
        e8('Eb5 G5 Bb5 G5 Eb5 G5 Bb5 Eb6'), e8('A5 C#6 E6 C#6 A5 C#6 E6 A6'),
      ],
      harm: [ch('Dm@4'), ch('Gm@4'), '.*8 Eb4*2 G4*2 Bb4*2 G4*2', 'C4*2 Eb4*2 G4*4 Eb4*2 D4*2 C4*4', ch('Dm@4'), ch('Gm@4'), ch('Eb@4'), ch('A@4')],
      bass: [bGallop('D3'), bGallop('G2'), bGallop('Eb3'), bGallop('C3'), bGallop('D3'), bGallop('G2'), bGallop('Eb3'), bWalk('A2', 4, 'G2')],
      drums: bossA,
    }),
    pat({
      lead: [
        climb(['D5', 'G5', 'Bb5', 'D6']), soar(['Eb5', 'G5', 'Bb5', 'Eb6']),
        climb(['F5', 'A5', 'D6', 'F6']), soar(['A5', 'C#6', 'E6', 'A6']),
        climb(['Bb5', 'D6', 'G6', 'Bb6']), soar(['Bb5', 'Eb6', 'G6', 'Bb6']),
        climb(['C6', 'Eb6', 'G6', 'Eb6']), e8('E6 C#6 A5 E5 A5 C#6 A5 D5'),
      ],
      harm: ['Gm@3', 'Eb@4', 'Dm@4', 'A@3', 'Gm@3', 'Eb@4', 'Cm@4', 'A@3'].map(ch2),
      bass: [bGallop('G2'), bGallop('Eb3'), bGallop('D3'), bGallop('A2'), bGallop('G2'), bGallop('Eb3'), bGallop('C3'), bGallop('A2')],
      drums: bossB,
    }),
  ],
};

// Shadow Report: C Phrygian, 130 bpm, pulse25. The tiptoe of Quiet Recon with a Db, over a faster groove.
const BOSS_METHOD: Song = {
  id: 'boss-method',
  title: 'Shadow Report',
  bpm: 130,
  lead: 'pulse25',
  intro: [
    pat({
      lead: ['.*4 C5*2 .*2 Eb5*2 .*2 G5*4', 'D5*3 .*1 F5*3 .*1 G5*4 B4*2 C5*2'],
      harm: [ch('Cm@4'), ch('G7@3')],
      bass: [bSpy('C3'), bSpy('G2')],
      drums: [BK, BFILL],
    }),
  ],
  loop: [
    pat({
      lead: [
        mode(METHOD_A[0], { D: 'Db' }), mode(METHOD_A[1], { D: 'Db' }),
        'Ab5*8 .*8', '.*16',
        mode(METHOD_A[4], { D: 'Db' }), mode(METHOD_A[5], { D: 'Db' }),
        e8('Ab5 Db6 F6 Ab6 F6 Db6 Ab5 F5'), e8('G5 B5 D6 F6 D6 B5 G5 B5'),
      ],
      harm: [ch('Cm@4'), ch('Fm@3'), '.*8 Db4*2 F4*2 Ab4*2 F4*2', 'G3*2 B3*2 D4*4 F4*2 D4*2 B3*4', ch('Cm@4'), ch('Fm@3'), ch('Db@4'), ch('G7@3')],
      bass: [bSpy('C3'), bSpy('F2'), bSpy('Db3'), bSpy('G2'), bSpy('C3'), bSpy('F2'), bSpy('Db3'), bSpy('G2')],
      drums: bossA,
    }),
    pat({
      lead: [
        climb(['C5', 'Eb5', 'Ab5', 'C6']), soar(['D5', 'F5', 'Bb5', 'D6']),
        climb(['Eb5', 'G5', 'C6', 'Eb6']), soar(['G5', 'B5', 'D6', 'F6']),
        climb(['Ab5', 'C6', 'Eb6', 'Ab6']), soar(['Bb5', 'D6', 'F6', 'Bb6']),
        climb(['C6', 'Eb6', 'G6', 'Eb6']), e8('D6 B5 G5 F5 D5 B4 D5 C5'),
      ],
      harm: ['Ab@3', 'Bb@3', 'Cm@4', 'G7@3', 'Ab@3', 'Bb@3', 'Cm@4', 'G7@3'].map(ch2),
      bass: [bGallop('Ab2'), bGallop('Bb2'), bGallop('C3'), bGallop('G2'), bGallop('Ab2'), bGallop('Bb2'), bGallop('C3'), bWalk('G2', 4, 'C3')],
      drums: bossB,
    }),
  ],
};

export const SONGS: Record<SongId, Song> = {
  title: TITLE,
  basics: BASICS,
  'client-side': CLIENT,
  injection: INJECTION,
  'server-side': SERVER,
  logic: LOGIC,
  method: METHOD,
  'boss-basics': BOSS_BASICS,
  'boss-client-side': BOSS_CLIENT,
  'boss-injection': BOSS_INJECTION,
  'boss-server-side': BOSS_SERVER,
  'boss-logic': BOSS_LOGIC,
  'boss-method': BOSS_METHOD,
};

/** The song for a `data-song` value. Unknown or missing names play the title. */
export function songFor(id: string | undefined): Song {
  return id !== undefined && Object.prototype.hasOwnProperty.call(SONGS, id) ? SONGS[id as SongId] : TITLE;
}
