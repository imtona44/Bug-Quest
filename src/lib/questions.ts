export type OptionIndex = 0 | 1 | 2 | 3;
export interface Question { id: string; prompt: string; options: [string, string, string, string]; correct: OptionIndex; explain: string }
