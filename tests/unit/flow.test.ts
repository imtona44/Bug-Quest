import { describe, expect, it } from 'vitest';
import { clampStep, validateFlow, type Actor } from '../../src/lib/flow';

const actors: Actor[] = [
  { id: 'a', label: 'Attacker', kind: 'attacker' },
  { id: 's', label: 'Server', kind: 'server' },
];

describe('clampStep', () => {
  it('keeps steps inside 0..count', () => {
    expect(clampStep(-1, 5)).toBe(0);
    expect(clampStep(3, 5)).toBe(3);
    expect(clampStep(6, 5)).toBe(5);
  });
  it('handles a flow with no steps', () => {
    expect(clampStep(1, 0)).toBe(0);
  });
});

describe('validateFlow', () => {
  it('accepts steps between known actors, including self-steps', () => {
    expect(() =>
      validateFlow(actors, [
        { from: 'a', to: 's', label: 'x', caption: 'x' },
        { from: 's', to: 's', label: 'x', caption: 'x' },
      ]),
    ).not.toThrow();
  });
  it('rejects duplicate actor ids', () => {
    expect(() =>
      validateFlow(
        [
          { id: 'a', label: 'A', kind: 'attacker' },
          { id: 'a', label: 'B', kind: 'server' },
        ],
        [],
      ),
    ).toThrow('AttackFlow: duplicate actor id "a"');
  });
  it('names the step and actor that is wrong', () => {
    expect(() =>
      validateFlow(actors, [
        { from: 'a', to: 's', label: 'x', caption: 'x' },
        { from: 'a', to: 'victim', label: 'x', caption: 'x' },
      ]),
    ).toThrow('AttackFlow: step 2 uses unknown actor "victim"');
  });
  it('rejects a label longer than 24 characters', () => {
    expect(() =>
      validateFlow(actors, [
        { from: 'a', to: 's', label: 'x'.repeat(24), caption: 'x' },
        { from: 'a', to: 's', label: 'x'.repeat(25), caption: 'x' },
      ]),
    ).toThrow('AttackFlow: step 2 label is too long (max 24 characters)');
  });
});
