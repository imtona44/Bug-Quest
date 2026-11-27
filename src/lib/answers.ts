export function normalizeAnswer(s: string): string {
  let t = s.trim().toLowerCase().replace(/\s+/g, ' ');
  if (t.length >= 2 && /^(['"`]).*\1$/.test(t)) t = t.slice(1, -1).trim();
  return t;
}

export function isCorrect(input: string, answer: string | string[]): boolean {
  const got = normalizeAnswer(input);
  if (got === '') return false;
  const accepted = (Array.isArray(answer) ? answer : [answer]).map(normalizeAnswer);
  return accepted.includes(got);
}
