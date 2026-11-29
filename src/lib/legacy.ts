/**
 * The question ids each level had before question banks (2026-11-29).
 * Frozen history: used once to turn old, fully solved saves into 3 stars. Never edit.
 */
export const LEGACY_IDS: Readonly<Record<string, readonly string[]>> = {
  basics: ['dns', 'status-200', 'get-method', 'stateless'],
  'open-redirect': ['location-header', 'redirect-status', 'dot-trick', 'interstitial'],
  hpp: ['hpp-duplicate', 'hpp-php', 'hpp-amp', 'hpp-twitter'],
  csrf: ['csrf-cookie', 'csrf-get', 'csrf-token', 'samesite'],
  'html-injection': ['html-vs-xss', 'html-phishing', 'html-entity', 'html-error-param'],
  crlf: ['crlf-cr', 'crlf-lf', 'crlf-cookie', 'crlf-bypass'],
  xss: ['entity-lt', 'stored-name', 'js-breakout', 'httponly'],
  'template-injection': ['tpl-49', 'tpl-ssti', 'tpl-email', 'tpl-smarty'],
  sqli: ['sqli-quote', 'sqli-comment', 'sqli-blind', 'sqli-fix'],
  ssrf: ['ssrf-who', 'ssrf-localhost', 'ssrf-metadata', 'ssrf-blind', 'ssrf-esea-trick'],
  xxe: ['xxe-name', 'xxe-dtd', 'xxe-file', 'xxe-wikiloc'],
  rce: ['rce-name', 'rce-separator', 'rce-id', 'rce-library', 'rce-secret'],
  memory: ['mem-overflow', 'mem-language', 'mem-read', 'mem-fuzz'],
  'subdomain-takeover': ['sub-cname', 'sub-dangling', 'sub-s3', 'sub-censys'],
  'race-conditions': ['race-name', 'race-parallel', 'race-fix', 'race-shopify'],
  idor: ['idor-check', 'idor-accounts', 'idor-random', 'idor-pin'],
  oauth: ['oauth-redirect', 'oauth-state', 'oauth-slack', 'oauth-at', 'oauth-scope'],
  'app-logic': ['logic-where', 'logic-permission', 'config-s3', 'logic-mass'],
  reports: ['rep-policy', 'rep-steps', 'rep-karlsson', 'rep-days', 'rep-poc'],
};
