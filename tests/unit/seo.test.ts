// @vitest-environment node
// Builds the site twice (at the root, and the way GitHub Pages serves it) and checks the link-preview tags and the sitemap.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const SITE = 'https://imtona44.github.io';
const BASE = '/Bug-Quest';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bq-seo-'));
const rootDir = path.join(tmp, 'root').split(path.sep).join('/');
const subDir = path.join(tmp, 'sub').split(path.sep).join('/');

function build(outDir: string, env: Record<string, string>) {
  const e = { ...process.env, ...env, BQ_OUT_DIR: outDir } as Record<string, string>;
  delete e.PUBLIC_E2E;
  // vitest sets its own BASE_URL, MODE, DEV, PROD, NODE_ENV and VITEST*: left in, they would reach the child build.
  for (const k of Object.keys(e)) if (/^(BASE_URL|MODE|DEV|PROD|SSR|NODE_ENV|VITEST.*|VITE_.*)$/.test(k)) delete e[k];
  if (!env.BQ_SITE) delete e.BQ_SITE;
  if (!env.BQ_BASE) delete e.BQ_BASE;
  const r = spawnSync('npx', ['astro', 'build'], { env: e, shell: true, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`build failed\n${r.stdout}\n${r.stderr}`);
}

function pages(dir: string): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    for (const n of fs.readdirSync(d)) {
      const p = path.join(d, n);
      if (fs.statSync(p).isDirectory()) walk(p);
      else if (n.endsWith('.html')) out.push(p);
    }
  };
  walk(dir);
  return out;
}

const meta = (html: string, key: string) =>
  html.match(new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)"`))?.[1];
const canonical = (html: string) => html.match(/<link rel="canonical" href="([^"]*)"/)?.[1];

beforeAll(() => {
  build(rootDir, {});
  build(subDir, { BQ_SITE: SITE, BQ_BASE: BASE });
}, 600_000);
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

describe('link previews', () => {
  it('every page has og:title, og:description and twitter:card (both builds)', () => {
    for (const dir of [rootDir, subDir]) {
      const files = pages(dir);
      expect(files.length).toBeGreaterThanOrEqual(39);
      for (const f of files) {
        const html = fs.readFileSync(f, 'utf8');
        expect(meta(html, 'og:title'), f).toBeTruthy();
        expect(meta(html, 'og:description'), f).toBeTruthy();
        expect(meta(html, 'og:site_name'), f).toBe('Bug Quest');
        expect(meta(html, 'twitter:card'), f).toBe('summary_large_image');
        expect(meta(html, 'twitter:title'), f).toBe(meta(html, 'og:title'));
      }
    }
  });

  it('with site and base set, image and canonical URLs are absolute and under the base', () => {
    for (const f of pages(subDir)) {
      const html = fs.readFileSync(f, 'utf8');
      const rel = path.relative(subDir, f).split(path.sep).join('/').replace(/index\.html$/, '');
      const expected = `${SITE}${BASE}/${rel}`;
      expect(canonical(html), f).toBe(expected);
      expect(meta(html, 'og:url'), f).toBe(expected);
      expect(meta(html, 'og:image'), f).toBe(`${SITE}${BASE}/og.png`);
      expect(meta(html, 'twitter:image'), f).toBe(`${SITE}${BASE}/og.png`);
      expect(meta(html, 'og:image:width')).toBe('1200');
      expect(meta(html, 'og:image:height')).toBe('630');
      expect(meta(html, 'og:image:alt')).toBeTruthy();
    }
  });

  it('without a site, no absolute-URL tags are emitted', () => {
    for (const f of pages(rootDir)) {
      const html = fs.readFileSync(f, 'utf8');
      for (const k of ['og:url', 'og:image', 'og:image:width', 'twitter:image']) expect(meta(html, k), `${k} ${f}`).toBeUndefined();
      expect(canonical(html), f).toBeUndefined();
      expect(html).not.toMatch(/(?:content|href)="undefined/);
    }
  });

  it('ships the preview image', () => {
    const png = fs.readFileSync(path.join(subDir, 'og.png'));
    expect(png.readUInt32BE(16)).toBe(1200);
    expect(png.readUInt32BE(20)).toBe(630);
    expect(png.length).toBeLessThan(300 * 1024);
  });
});

describe('sitemap and robots', () => {
  const locs = (xml: string) => [...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]);

  it('lists every page except the jukebox, with absolute URLs', () => {
    const xml = fs.readFileSync(path.join(subDir, 'sitemap.xml'), 'utf8');
    const expected = pages(subDir)
      .map((f) => `${SITE}${BASE}/${path.relative(subDir, f).split(path.sep).join('/').replace(/index\.html$/, '')}`)
      .sort();
    expect(expected.length).toBeGreaterThanOrEqual(39);
    expect(locs(xml).sort()).toEqual(expected);
    expect(xml).not.toContain('jukebox');
    expect(locs(xml)).toContain(`${SITE}${BASE}/`);
  });

  it('robots.txt points at the sitemap', () => {
    const txt = fs.readFileSync(path.join(subDir, 'robots.txt'), 'utf8');
    expect(txt).toBe(`User-agent: *\nAllow: /\nSitemap: ${SITE}${BASE}/sitemap.xml\n`);
  });

  it('root build: valid sitemap with base-relative paths and no sitemap line in robots', () => {
    const xml = fs.readFileSync(path.join(rootDir, 'sitemap.xml'), 'utf8');
    expect(xml).toContain('<urlset');
    expect(locs(xml).every((l) => l.startsWith('/'))).toBe(true);
    expect(locs(xml).length).toBe(pages(rootDir).length);
    expect(fs.readFileSync(path.join(rootDir, 'robots.txt'), 'utf8')).not.toContain('Sitemap:');
  });

  it('sub-path build has no references that skip the base', () => {
    const r = spawnSync('node', ['scripts/check-base-paths.mjs', subDir, BASE], { encoding: 'utf8', env: { ...process.env, MSYS_NO_PATHCONV: '1' } });
    expect(r.stdout + r.stderr).toMatch(/ 0 root-absolute/);
    expect(r.status).toBe(0);
  });
});
