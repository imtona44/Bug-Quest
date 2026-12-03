import type { APIContext } from 'astro';
import { getRooms } from '../lib/rooms';
import { url } from '../lib/site';

/** Every public page: the map, plus each room and its quiz. (The dev-only jukebox is not listed.) */
export async function GET({ site }: APIContext) {
  const paths = ['/', ...(await getRooms()).flatMap((r) => [`/rooms/${r.id}/`, `/rooms/${r.id}/quiz/`])];
  // With a site the entries are absolute; without one (local and e2e builds) they are paths under the base.
  const loc = (p: string) => (site ? new URL(url(p), site).href : url(p));
  const body = paths.map((p) => `  <url><loc>${loc(p)}</loc></url>`).join('\n');
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`,
    { headers: { 'Content-Type': 'application/xml; charset=utf-8' } },
  );
}
