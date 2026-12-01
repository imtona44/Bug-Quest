import type { TrackId } from '../tracks';
import { D, E, I, L, M, O, R, TR, U, type Part, type Ramp, type Stamp } from './engine';

// The six world bosses, 48 x 48 each. `lid` is the colour the eyes close to on a blink.
export interface BossDesign {
  parts: Part[];
  stamps: Stamp[];
  lid: string;
}

const ice: Ramp = [O, '#1b625c', '#3f8f87', '#7fd1c7'];
const crystal: Ramp = [O, '#3f8f87', '#7fd1c7', '#e8fffb'];
const iceD: Ramp = [O, '#0f2e2b', '#1b625c', '#3f8f87'];
const red: Ramp = [O, '#3a0e08', '#8a2a1a', '#c4412b'];
const redD: Ramp = [O, '#200805', '#3a0e08', '#5a1a10'];
const redL: Ramp = [O, '#5a1a10', '#c4412b', '#ef7d57'];
const slate: Ramp = [O, '#3b3557', '#6f6894', '#b9b2d4'];
const slateD: Ramp = [O, '#211d33', '#3b3557', '#6f6894'];
const glowR: Ramp = [O, '#5e1818', '#b13e53', '#ff6b5a'];
const visor: Ramp = [O, O, '#1a1c2c', '#262b3a'];
const sand: Ramp = [O, '#8f8466', '#c9bfa3', '#f4efe1'];
const sandD: Ramp = [O, '#5c5440', '#8f8466', '#c9bfa3'];
const crimson: Ramp = [O, '#3a0e14', '#72243e', '#b13e53'];
const brass: Ramp = [O, '#7a5a00', '#c4912b', '#ffcf4a'];
const green: Ramp = [O, '#2f5e1c', '#5a9e3a', '#9fe17a'];
const greenD: Ramp = [O, '#16300d', '#2f5e1c', '#5a9e3a'];
const metal: Ramp = [O, '#333c57', '#566c86', '#94b0c2'];
const socket: Ramp = [O, '#0b0f1a', O, '#262b3a'];
const cloak: Ramp = [O, '#3d2c00', '#7a5a00', '#c4912b'];
const cookie: Ramp = [O, '#8a5a2b', '#c4912b', '#e8b860'];
const hole: Ramp = [O, '#0b0f1a', O, '#1a1c2c'];

const ANGRY_L = ['xxx....', '.xxxx..', '.xgggxx', '..xgcgx', '...xxx.'];
const ANGRY_R = ['....xxx', '..xxxx.', 'xxgggx.', 'xgcgx..', '.xxx...'];
/** Angry left and right eyes, g = glow, c = pupil. */
const angryL = (x: number, y: number, g: string, c: string): Stamp => ({ x, y, c: { g, c }, rows: ANGRY_L, eye: true });
const angryR = (x: number, y: number, g: string, c: string): Stamp => ({ x, y, c: { g, c }, rows: ANGRY_R, eye: true });

export const BOSS_DESIGNS: Record<TrackId, BossDesign> = {
  // World 1: Frost Golem, a glacier of a brute with ice-shard fists.
  basics: {
    lid: '#1b625c',
    parts: [
      { f: U(TR(13, 16, 17, 2, 21, 15), TR(27, 15, 31, 2, 35, 16), TR(20, 13, 24, 4, 28, 13)), r: crystal },
      { f: U(R(14, 38, 20, 46), R(28, 38, 34, 46)), r: iceD },
      { f: U(L(10, 20, 7, 34, 4.2), L(38, 20, 41, 34, 4.2)), r: ice },
      { f: E(24, 28, 15, 12), r: ice },
      { f: U(E(10, 19, 6.5, 5.5), E(38, 19, 6.5, 5.5)), r: ice },
      { f: U(TR(3, 19, 6, 5, 13, 15), TR(45, 19, 42, 5, 35, 15)), r: crystal },
      { f: U(E(7, 38, 6.5, 6.5), E(41, 38, 6.5, 6.5)), r: ice },
      { f: U(TR(2, 36, 0, 30, 6, 33), TR(46, 36, 48, 30, 42, 33), TR(5, 44, 2, 47, 9, 44), TR(43, 44, 46, 47, 39, 44)), r: crystal },
      { f: E(24, 18, 8, 6.5), r: iceD },
      { f: R(18, 22, 30, 25), r: iceD },
    ],
    stamps: [
      angryL(16, 15, '#73eff7', '#ffffff'),
      angryR(25, 15, '#73eff7', '#ffffff'),
      { x: 18, y: 22, rows: ['xxxxxxxxxxxxx', 'xwxwxwxwxwxwx', 'x.w.w.w.w.w.x'] },
      {
        x: 17,
        y: 27,
        c: { g: '#73eff7' },
        rows: ['g.....g.....', '..g..g..g...', '...gg....g..', '..g......g..', '.g........g.'],
      },
      { x: 2, y: 8, rows: ['w.......w'] },
      { x: 40, y: 4, rows: ['w', '', 'w'] },
    ],
  },

  // World 2: Crumb Wraith, a cloaked phantom wearing a cracked cookie mask.
  'client-side': {
    lid: '#3d2c00',
    parts: [
      { f: U(TR(14, 34, 34, 34, 9, 47), TR(16, 34, 30, 34, 23, 47), TR(18, 34, 35, 34, 39, 46)), r: cloak },
      { f: U(E(24, 22, 14, 14), R(10, 22, 38, 34)), r: cloak },
      { f: U(L(12, 24, 3, 37, 2.6), L(36, 24, 45, 37, 2.6)), r: cloak },
      { f: E(24, 15, 11.5, 11), r: cloak },
      { f: E(24, 17, 8.5, 9), r: hole },
      { f: D(E(24, 18, 7, 7), E(30.5, 11.5, 3, 3)), r: cookie },
    ],
    stamps: [
      angryL(17, 14, '#ff4a3a', '#fff4c4'),
      angryR(25, 14, '#ff4a3a', '#fff4c4'),
      { x: 19, y: 21, rows: ['xxxxxxxxxx', 'xwxwxxwxwx', '.xxxxxxxx.'] },
      { x: 23, y: 11, rows: ['x', 'x.', '.x', 'x'] },
      ...(
        [
          [19, 12],
          [28, 19],
          [18, 19],
          [26, 24],
        ] as const
      ).map(([x, y]): Stamp => ({ x, y, c: { k: '#3a2210' }, rows: ['kk'] })),
      { x: 0, y: 36, c: { b: '#fff4c4' }, rows: ['b.b.b', 'bbbbb'] },
      { x: 43, y: 36, c: { b: '#fff4c4' }, rows: ['b.b.b', 'bbbbb'] },
      { x: 6, y: 8, c: { q: '#ffcf4a' }, rows: ['q.', '..', '.q'] },
      { x: 40, y: 24, c: { q: '#ffcf4a' }, rows: ['q', '', 'q.'] },
      { x: 36, y: 6, c: { q: '#c4912b' }, rows: ['qq', 'q.'] },
    ],
  },

  // World 3: Venom Cobra, a rearing king cobra, fangs dripping venom.
  injection: {
    lid: '#3a0e08',
    parts: [
      { f: D(E(24, 41, 20, 6), E(24, 41, 13, 3)), r: red },
      { f: U(L(24, 42, 30, 33, 4), L(30, 33, 24, 24, 4.5)), r: redL },
      { f: D(E(24, 44.5, 15, 3.5), E(24, 44.5, 8, 1.2)), r: red },
      {
        f: U(E(24, 16, 15, 12), TR(9, 16, 3, 29, 15, 24), TR(39, 16, 45, 29, 33, 24)),
        r: redD,
        pat: (x, y) => x % 4 === 0 && y > 8 && y < 26,
      },
      { f: E(24, 17, 10, 9), r: red },
      { f: E(24, 12, 7.5, 6), r: red },
      { f: E(24, 17, 5.5, 3.5), r: red },
    ],
    stamps: [
      angryL(16, 9, '#ffcf4a', '#fff4c4'),
      angryR(26, 9, '#ffcf4a', '#fff4c4'),
      {
        x: 18,
        y: 19,
        c: { R: '#200805', t: '#d4537e' },
        rows: ['xxxxxxxxxxxx', 'xwwRRRRRRwwx', 'x.wRRRRRRw.x', 'x..RRRRRR..x', 'xw.RRttRR.wx', '.xwxxxxxxwx.'],
      },
      // The fourth row starts with a space, kept as drawn in the approved art.
      { x: 19, y: 25, c: { g: '#9fe17a' }, rows: ['g........g', 'g........g', '..........', ' ........g'] },
      { x: 10, y: 14, c: { g: '#ffcf4a' }, rows: ['.gg.', 'gxxg', 'gxxg', '.gg.'] },
      { x: 34, y: 14, c: { g: '#ffcf4a' }, rows: ['.gg.', 'gxxg', 'gxxg', '.gg.'] },
      { x: 25, y: 28, c: { e: '#ef7d57' }, rows: ['eeee', '', 'eeee', '', 'eeee'] },
      { x: 8, y: 40, c: { e: '#5a1a10' }, rows: ['e.e.e.e.e.e.e.e.e.e.e.e.e.e.e.e'] },
    ],
  },

  // World 4: Daemon Crab, an armored mech crab with crusher claws.
  'server-side': {
    lid: '#1a1c2c',
    parts: [
      { f: M(U(L(14, 32, 6, 40, 1.3), L(7, 40, 4, 46, 1.2), L(16, 34, 11, 44, 1.3), L(11, 44, 9, 47, 1.1)), 48), r: slateD },
      { f: M(L(13, 27, 8, 15, 2.2), 48), r: slate },
      { f: M(U(E(8, 7, 7, 4.2), E(9, 16, 6, 3.2), E(12, 13, 4.5, 4.5)), 48), r: slate },
      { f: L(24, 20, 21, 7, 0.7), r: metal },
      { f: U(R(18, 14, 19, 22), R(28, 14, 29, 22)), r: slateD },
      { f: U(E(18.5, 12, 2.6, 2.6), E(28.5, 12, 2.6, 2.6)), r: glowR },
      { f: E(24, 29, 18, 9), r: slate },
      { f: E(24, 24, 12, 4.5), r: slateD },
      { f: R(14, 26, 33, 29), r: visor },
    ],
    stamps: [
      { x: 15, y: 27, c: { g: '#ff6b5a', c: '#ffd0c8' }, rows: ['gggg..........gggg', '.gcgg........ggcg.'] },
      { x: 19, y: 31, rows: ['wxwxwxwxwx'] },
      { x: 16, y: 34, rows: ['x.x.x.x.x.x.x.x.x'] },
      { x: 20, y: 5, c: { r: '#ff6b5a' }, rows: ['r'] },
      { x: 9, y: 24, rows: ['w'] },
      { x: 38, y: 24, rows: ['w'] },
      { x: 12, y: 31, rows: ['w'] },
      { x: 35, y: 31, rows: ['w'] },
      { x: 2, y: 10, rows: ['wxwxwxw'] },
      { x: 39, y: 10, rows: ['wxwxwxw'] },
      { x: 3, y: 13, rows: ['xwxwxw'] },
      { x: 39, y: 13, rows: ['wxwxwx'] },
    ],
  },

  // World 5: Lock Knight, a horned sentinel with a giant key-blade.
  logic: {
    lid: '#1a1c2c',
    parts: [
      { f: U(TR(9, 18, 39, 18, 5, 47), TR(9, 18, 39, 18, 43, 47)), r: crimson },
      { f: U(R(17, 38, 22, 46), R(26, 38, 31, 46)), r: sandD },
      { f: R(14, 24, 34, 38), r: sand },
      { f: U(L(43, 24, 43, 47, 1.9), D(E(43, 20, 5.5, 5.5), E(43, 20, 2.2, 2.2))), r: brass },
      { f: U(E(11, 24, 8, 6), E(37, 24, 8, 6)), r: sand },
      { f: U(TR(3, 22, 7, 11, 13, 20), TR(45, 22, 41, 11, 35, 20)), r: sandD },
      { f: U(L(17, 10, 9, 1, 1.7), L(31, 10, 39, 1, 1.7)), r: sandD },
      { f: U(E(24, 15, 9.5, 10), R(14, 15, 34, 24)), r: sand },
    ],
    stamps: [
      {
        x: 16,
        y: 14,
        c: { g: '#ffcf4a', c: '#fff4c4' },
        eye: true,
        rows: ['xxxxxxxxxxxxxxxxx', 'xgggxxxxxxxxxgggx', 'xxggcxxxxxxxcggxx', 'xxxxxxxxxxxxxxxxx'],
      },
      { x: 22, y: 7, rows: ['.xx.', 'xxxx', '.xx.', '.xx.'] },
      { x: 21, y: 28, c: { t: '#c4912b' }, rows: ['.tttt.', 't....t', 'tttttt', 'ttxxtt', 'tttttt'] },
      { x: 14, y: 24, c: { t: '#c4912b' }, rows: ['ttttttttttttttttttttt'] },
      { x: 45, y: 38, c: { t: '#ffcf4a' }, rows: ['ttt', 't..', 'ttt', 'tt.', 'ttt'] },
      { x: 38, y: 32, c: { s: '#8f8466' }, rows: ['ssss', 'ssss'] },
      { x: 15, y: 20, rows: ['x.x.x.x.x.x.x.x.x.x'] },
    ],
  },

  // World 6: Recon Eye, an armored watcher drone that sees everything.
  method: {
    lid: '#566c86',
    parts: [
      { f: U(L(16, 38, 12, 47, 1), L(24, 40, 24, 47, 1), L(32, 38, 36, 47, 1)), r: greenD },
      { f: M(TR(3, 24, 11, 17, 11, 31), 48), r: greenD },
      { f: L(24, 8, 24, 1, 0.7), r: metal },
      { f: E(24, 24, 16, 16), r: green },
      { f: I(E(24, 24, 16, 16), R(0, 0, 47, 13)), r: greenD },
      { f: E(24, 26, 9, 9), r: socket },
      { f: D(E(24, 26, 8.5, 8.5), E(24, 26, 6.5, 6.5)), r: metal },
    ],
    stamps: [
      {
        x: 18,
        y: 20,
        c: { R: '#b13e53', Y: '#ef7d57' },
        eye: true,
        rows: [
          '....xxxx....',
          '..xxRRRRxx..',
          '.xRRRRRRRRx.',
          '.xRRYYYYRRx.',
          'xRRYYxxYYRRx',
          'xRRYxxxxYRRx',
          'xRRYxxxxYRRx',
          'xRRYYxxYYRRx',
          '.xRRYYYYRRx.',
          '.xRRRRRRRRx.',
          '..xxRRRRxx..',
          '....xxxx....',
        ],
      },
      { x: 20, y: 23, rows: ['w'] },
      {
        x: 14,
        y: 18,
        c: { m: '#566c86' },
        rows: ['mmmmmmmmmmmmmmmmmmmm', 'xxxmmmmmmmmmmmmmmxxx', '...xxxmmmmmmmmxxx...', '......xxxmmxxx......', '.........xx.........'],
      },
      { x: 22, y: 0, c: { y: '#9fe17a' }, rows: ['y...y', '.y.y.'] },
      { x: 3, y: 6, c: { G: '#5a9e3a' }, rows: ['.oo.', 'oGGo', '.oo.'] },
      { x: 41, y: 38, c: { G: '#5a9e3a' }, rows: ['.oo.', 'oGGo', '.oo.'] },
      { x: 11, y: 11, rows: ['x'] },
      { x: 36, y: 11, rows: ['x'] },
      { x: 9, y: 30, rows: ['w'] },
      { x: 38, y: 30, rows: ['w'] },
    ],
  },
};
