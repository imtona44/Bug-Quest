export const RUN_SIZE = 5;
export const HEARTS = 3;
/** A retake has at least this many questions that weren't in the last fight (when the bank allows). */
export const NEW_PER_RETAKE = 3;

export function shuffle<T>(items: readonly T[], rand: () => number = Math.random): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Pick a fight's questions: up to NEW_PER_RETAKE not seen last time, the rest from anything left, in random order. */
export function drawRun<T extends { id: string }>(
  bank: readonly T[],
  lastIds: readonly string[] = [],
  rand: () => number = Math.random,
): T[] {
  const size = Math.min(RUN_SIZE, bank.length);
  const fresh = shuffle(
    bank.filter((q) => !lastIds.includes(q.id)),
    rand,
  ).slice(0, Math.min(NEW_PER_RETAKE, size));
  const rest = shuffle(
    bank.filter((q) => !fresh.includes(q)),
    rand,
  ).slice(0, size - fresh.length);
  return shuffle([...fresh, ...rest], rand);
}
