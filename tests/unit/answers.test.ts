import { describe, expect, it } from 'vitest';
import { isCorrect, normalizeAnswer } from '../../src/lib/answers';

describe('normalizeAnswer', () => {
  it('trims, lowercases and collapses spaces', () => {
    expect(normalizeAnswer('  Http   Only ')).toBe('http only');
  });
  it('strips matching surrounding quotes', () => {
    expect(normalizeAnswer('"Location"')).toBe('location');
    expect(normalizeAnswer("'302'")).toBe('302');
  });
  it('keeps a lone quote character', () => {
    expect(normalizeAnswer("'")).toBe("'");
  });
});

describe('isCorrect', () => {
  it('accepts any listed answer, ignoring case', () => {
    expect(isCorrect('stored', ['stored', 'persistent'])).toBe(true);
    expect(isCorrect('Persistent', ['stored', 'persistent'])).toBe(true);
  });
  it('accepts a single string answer', () => {
    expect(isCorrect(' location ', 'Location')).toBe(true);
  });
  it('rejects wrong and empty input', () => {
    expect(isCorrect('reflected', 'stored')).toBe(false);
    expect(isCorrect('   ', '')).toBe(false);
  });
});
