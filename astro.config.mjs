import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import react from '@astrojs/react';

// For GitHub Pages (a project site served under a sub-path) the deploy workflow sets BQ_SITE and BQ_BASE.
// Unset, the site is served from the root, which is what dev, preview and the e2e tests use.
export default defineConfig({
  site: process.env.BQ_SITE || undefined,
  base: process.env.BQ_BASE || undefined,
  // The e2e run builds into its own folder (see playwright.config.ts) so its test hook can never end up in dist/.
  outDir: process.env.BQ_OUT_DIR || 'dist',
  integrations: [mdx(), react()],
});
