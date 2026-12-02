import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import react from '@astrojs/react';

export default defineConfig({
  // The e2e run builds into its own folder (see playwright.config.ts) so its test hook can never end up in dist/.
  outDir: process.env.BQ_OUT_DIR || 'dist',
  integrations: [mdx(), react()],
});
