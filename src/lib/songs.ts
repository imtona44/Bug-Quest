import { TRACK_IDS, type TrackId } from './tracks';

export type SongId = 'title' | TrackId | `boss-${TrackId}`;
export const SONG_IDS: SongId[] = ['title', ...TRACK_IDS, ...TRACK_IDS.map((t) => `boss-${t}` as const)];

export type Voice = 'pulse12' | 'pulse25' | 'pulse50' | 'triangle';

export interface Pattern {
  /** One token per 16th-note step, space-separated: a note like "C5" or "F#4", "-" to hold, "." for a rest. */
  lead: string;
  /** Chord tokens like "Am", "C", "G7", "Fmaj7" (arpeggiated) or plain notes, plus "-" and ".". Optional. */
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

const CHORD = /^([A-G])([#b]?)(maj7|m7|maj|m|7|dim|sus4)?$/;

/** "Am" is A4, C5, E5. The root sits in octave 4 and the other tones stack upward. */
export function chordHz(token: string): number[] {
  const m = CHORD.exec(token);
  if (!m) throw new Error(`Bad chord "${token}"`);
  const root = 12 * 5 + pitchClass(m[1], m[2]);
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
// Helpers for writing patterns: a bar is 16 tokens, so build them from short pieces.
const HOLD15 = Array<string>(15).fill('-').join(' ');
/** Join bars (each 16 tokens) into one lane. */
const bars = (...b: string[]) => b.join(' ');
/** A chord struck on the downbeat and held for the bar. */
const chord = (c: string) => `${c} ${HOLD15}`;
/** A chord struck on beats 1 and 3, so the arpeggio re-triggers mid-bar. */
const chord2 = (c: string) => `${c} - - - - - - - ${c} - - - - - - -`;
/** March bass: root and fifth, a quarter note each with a short gap. */
const march = (root: string, fifth: string) => `${root} - . . ${fifth} - . . ${root} - . . ${fifth} - . .`;
/** Driving bass: eighth notes, root and the octave above. */
const drive = (root: string, octave: string) => `${root} - ${octave} - ${root} - ${octave} - ${root} - ${octave} - ${root} - ${octave} -`;

const KICK_SNARE = 'kh . h . sh . h . kh . h . sh . h .';
const KICK_SNARE_B = 'kh . h . sh . h . kh . kh . sh . h h';
const CHORUS_BEAT = 'kh . h . sh . h . kh . kh . sh . h o';
const FILL = 'kh . h . sh . h . s . s . s s s s';

// Title theme: C major heroic march, 120 bpm, intro 2 bars then A (verse) and B (chorus), 8 bars each.
// The hook is the 2-bar "G G C~ E~ E D C | D~ . G G B D" call (bars 1-2 of A), answered a step later and returned in bars 5-6.
const TITLE: Song = {
  id: 'title',
  title: 'Bug Quest',
  bpm: 120,
  lead: 'pulse25',
  intro: [
    {
      lead: bars('C5 - - . C5 . C5 - E5 - - . G5 - - -', 'G5 - - - D5 - - - B4 - - - D5 - . .'),
      harmony: bars(chord('C'), chord('G')),
      bass: bars(march('C3', 'G2'), march('G2', 'D3')),
      drums: bars(KICK_SNARE, FILL),
    },
  ],
  loop: [
    // A: the verse. C G | Am F | C G | F G
    {
      lead: bars(
        'G4 - - G4 C5 - - - E5 - - E5 D5 - C5 -',
        'D5 - - - - - - - G4 - - G4 B4 - D5 -',
        'A4 - - A4 C5 - - - E5 - - E5 D5 - C5 -',
        'A4 - - - C5 - - - F5 - - - E5 - D5 -',
        'G4 - - G4 C5 - - - E5 - - E5 D5 - C5 -',
        'D5 - - - - - - - G4 - - G4 B4 - D5 -',
        'A4 - - A4 C5 - - - F5 - - F5 E5 - D5 -',
        'B4 - - B4 D5 - - - G5 - - - - - - -',
      ),
      harmony: bars(chord('C'), chord('G'), chord('Am'), chord('F'), chord('C'), chord('G'), chord('F'), chord('G')),
      bass: bars(
        march('C3', 'G2'), march('G2', 'D3'), march('A2', 'E3'), march('F2', 'C3'),
        march('C3', 'G2'), march('G2', 'D3'), march('F2', 'C3'), march('G2', 'D3'),
      ),
      drums: bars(KICK_SNARE, KICK_SNARE_B, KICK_SNARE, KICK_SNARE_B, KICK_SNARE, KICK_SNARE_B, KICK_SNARE, KICK_SNARE_B),
    },
    // B: the chorus, rising above A. F G Em Am Dm G C C
    {
      lead: bars(
        'A5 - - A5 C6 - - - A5 - - F5 A5 - C6 -',
        'B5 - - B5 D6 - - - B5 - - G5 B5 - D6 -',
        'G5 - - G5 B5 - - - E6 - - - D6 - B5 -',
        'C6 - - - A5 - - - E5 - - E5 A5 - C6 -',
        'D6 - - D6 A5 - - - F5 - - A5 D6 - - -',
        'B5 - - - D6 - - - G6 - - - D6 - B5 -',
        'E6 - - E6 G6 - - - E6 - - C6 E6 - - -',
        'G5 . A5 . B5 . C6 . D6 . E6 . G6 - - -',
      ),
      harmony: bars(chord2('F'), chord2('G'), chord2('Em'), chord2('Am'), chord2('Dm'), chord2('G'), chord2('C'), chord2('C')),
      bass: bars(
        drive('F2', 'F3'), drive('G2', 'G3'), drive('E2', 'E3'), drive('A2', 'A3'),
        drive('D2', 'D3'), drive('G2', 'G3'), drive('C3', 'C4'), drive('C3', 'C4'),
      ),
      drums: bars(CHORUS_BEAT, CHORUS_BEAT, CHORUS_BEAT, CHORUS_BEAT, CHORUS_BEAT, CHORUS_BEAT, CHORUS_BEAT, FILL),
    },
  ],
};

/** Task 1 has the title only; the world and boss songs arrive in the next task. */
export const SONGS: Partial<Record<SongId, Song>> = { title: TITLE };

/** The song for a `data-song` value. Unknown or missing names play the title. */
export function songFor(id: string | undefined): Song {
  return (id !== undefined && Object.prototype.hasOwnProperty.call(SONGS, id) ? SONGS[id as SongId] : undefined) ?? TITLE;
}
