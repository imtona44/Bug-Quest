export type OptionIndex = 0 | 1 | 2 | 3;
export interface Question { id: string; prompt: string; options: [string, string, string, string]; correct: OptionIndex; explain: string }
/** The pre-battle typed-answer shape. Only read while banks are being rewritten (removed in Task 11). */
export interface LegacyQuestion { id: string; prompt: string; answer: string | string[]; hint: string }

const first = (a: string | string[]) => (Array.isArray(a) ? a[0] : a);
const isNew = (q: Question | LegacyQuestion): q is Question => 'options' in q;

/** New-shape questions pass through. A legacy one becomes: its answer, then the next three other answers in the bank. */
export function toQuestion(raw: Question | LegacyQuestion, bank: readonly (Question | LegacyQuestion)[]): Question {
  if (isNew(raw)) return raw;
  const right = first(raw.answer);
  const others = bank
    .filter((q) => q !== raw)
    .map((q) => (isNew(q) ? q.options[q.correct] : first(q.answer)))
    .filter((o, i, all) => o !== right && all.indexOf(o) === i)
    .slice(0, 3);
  return { id: raw.id, prompt: raw.prompt, options: [right, others[0], others[1], others[2]], correct: 0, explain: `The answer is ${right}.` };
}

/** For the old typed-answer UI until Task 5 replaces it. */
export function toLegacy(q: Question): LegacyQuestion {
  return { id: q.id, prompt: q.prompt, answer: [q.options[q.correct]], hint: q.explain };
}
