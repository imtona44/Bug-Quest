/**
 * How many questions each level had before question banks (2026-11-29).
 * Frozen history: used once to turn old, fully solved saves into 3 stars. Never edit.
 */
export const LEGACY_QUESTIONS: Readonly<Record<string, number>> = {
  basics: 4,
  'open-redirect': 4,
  hpp: 4,
  csrf: 4,
  'html-injection': 4,
  crlf: 4,
  xss: 4,
  'template-injection': 4,
  sqli: 4,
  ssrf: 5,
  xxe: 4,
  rce: 5,
  memory: 4,
  'subdomain-takeover': 4,
  'race-conditions': 4,
  idor: 4,
  oauth: 5,
  'app-logic': 4,
  reports: 5,
};
