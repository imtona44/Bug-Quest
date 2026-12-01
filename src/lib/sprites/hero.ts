import { E, I, D, L, O, R, TR, U, type Part, type Ramp, type Stamp } from './engine';

// The hunter: long field coat, headset, a glowing code-blade. 32 x 32.
const cyanBlade: Ramp = [O, '#1f6f8b', '#73eff7', '#ffffff'];
const metal: Ramp = [O, '#333c57', '#566c86', '#94b0c2'];
const brown: Ramp = [O, '#3a2210', '#5d3a1a', '#8a5a2b'];
const coat: Ramp = [O, '#141a33', '#29366f', '#3b5dc9'];
const pants: Ramp = [O, '#1a1c2c', '#262b3a', '#333c57'];
const tee: Ramp = [O, '#1f2433', '#262b3a', '#333c57'];
const skin: Ramp = [O, '#c98e6b', '#f4c7a1', '#ffe2c4'];
const hairD: Ramp = [O, '#1a1c2c', '#2b2f3a', '#4a5068'];

export const HERO: { parts: Part[]; stamps: Stamp[] } = {
  parts: [
    { f: L(26, 1, 26, 20, 1.5), r: cyanBlade },
    { f: R(23, 20, 29, 21), r: metal },
    { f: R(25, 22, 27, 24), r: brown },
    { f: (x, y) => y >= 16 && y <= 30 && x >= 9 - (y - 16) * 0.35 && x <= 22 + (y - 16) * 0.35, r: coat },
    { f: U(R(12, 24, 14, 28), R(17, 24, 19, 28)), r: pants },
    { f: U(R(11, 29, 14, 31), R(17, 29, 20, 31)), r: brown },
    { f: R(13, 16, 18, 23), r: tee },
    { f: U(R(7, 16, 9, 23), L(21, 17, 25, 22, 1.6)), r: coat },
    { f: E(15.5, 10, 5.2, 5.5), r: skin },
    {
      f: D(
        U(E(15.5, 6.8, 6, 3.8), TR(9, 7, 8, 3.5, 12, 5), TR(12, 5, 14, 2, 17, 5), TR(16, 5, 19, 2.5, 21, 6), TR(20, 6, 22.5, 4.5, 22, 9)),
        I(E(15.5, 11, 4.6, 4.6), R(0, 8, 31, 31)),
      ),
      r: hairD,
    },
    { f: E(10, 10.5, 1.4, 2), r: metal },
  ],
  stamps: [
    { x: 12, y: 9, rows: ['xx..xx'] },
    { x: 12, y: 10, c: { c: '#73eff7' }, rows: ['.x..x.'] },
    { x: 12, y: 11, rows: ['.x..x.'] },
    { x: 14, y: 13, c: { S: '#c98e6b' }, rows: ['SS'] },
    { x: 9, y: 12, c: { c: '#73eff7' }, rows: ['c', 'cc', '.ccc'] },
    { x: 12, y: 16, c: { c: '#73eff7' }, rows: ['c', 'c', 'cc', 'c', 'c', 'c', 'cc', 'c', 'c', 'c', 'c', 'c'] },
    { x: 19, y: 16, c: { c: '#73eff7' }, rows: ['.c', '.c', 'cc', '.c', '.c', '.c', 'cc', '.c', '.c', '.c', '.c', '.c'] },
    { x: 13, y: 23, c: { t: '#ffcf4a' }, rows: ['tttttt'] },
    { x: 14, y: 18, c: { c: '#73eff7' }, rows: ['cccc'] },
    { x: 6, y: 21, c: { c: '#73eff7', s: '#f4c7a1' }, rows: ['ccc', 'sss'] },
    { x: 23, y: 21, c: { s: '#f4c7a1' }, rows: ['sss'] },
  ],
};
