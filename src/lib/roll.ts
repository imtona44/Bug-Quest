/** How long the HUD's XP number takes to count to a new value. */
export const ROLL_MS = 600;

/** The number to show at progress t (0..1) of a roll from `from` to `to`, with cubic ease-out. */
export function rollAt(from: number, to: number, t: number): number {
  const k = Math.min(1, Math.max(0, t));
  const eased = 1 - (1 - k) ** 3;
  return Math.round(from + (to - from) * eased);
}
