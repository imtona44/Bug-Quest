import { describe, expect, it } from 'vitest';
import { ROLL_MS, rollAt } from '../../src/lib/roll';

describe('rollAt', () => {
  it('starts at from and ends at to', () => {
    expect(rollAt(0, 400, 0)).toBe(0);
    expect(rollAt(0, 400, 1)).toBe(400);
  });
  it('eases out (cubic)', () => {
    expect(rollAt(0, 400, 0.5)).toBe(350);
  });
  it('clamps t outside 0..1', () => {
    expect(rollAt(100, 500, -1)).toBe(100);
    expect(rollAt(100, 500, 2)).toBe(500);
  });
  it('counts down as well as up', () => {
    expect(rollAt(400, 0, 1)).toBe(0);
    expect(rollAt(400, 0, 0.5)).toBe(50);
  });
  it('takes 600 ms', () => {
    expect(ROLL_MS).toBe(600);
  });
});
