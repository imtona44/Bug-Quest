export const SITE_NAME = 'Bug Hunting Rooms';

export const BOOK = {
  title: 'Real-World Bug Hunting: A Field Guide to Web Hacking',
  author: 'Peter Yaworski',
  publisher: 'No Starch Press',
  year: 2019,
  url: 'https://nostarch.com/bughunting/',
} as const;

/** Prefix an internal path with the configured base, e.g. for GitHub Pages. */
export function url(path: string): string {
  return import.meta.env.BASE_URL.replace(/\/$/, '') + path;
}
