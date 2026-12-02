import { defineConfig } from 'vite';

// GitHub Pages project sites are served from /<repo>/, so CI sets
// GITHUB_PAGES_BASE. Local `npm run dev` stays at the site root.
export default defineConfig({
  base: process.env.GITHUB_PAGES_BASE || '/',
  server: {
    host: true,
    port: 5173,
  },
  preview: {
    host: true,
    port: 4173,
  },
});
