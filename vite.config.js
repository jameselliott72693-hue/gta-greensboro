import { defineConfig } from 'vite';

// GitHub Pages project sites are served from /<repo>/, so CI sets
// GITHUB_PAGES_BASE. Local `npm run dev` stays at the site root.
const buildStamp = [
  (process.env.GITHUB_SHA || 'local').slice(0, 7),
  new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
].join(' ');

export default defineConfig({
  base: process.env.GITHUB_PAGES_BASE || '/',
  define: {
    __GTA_BUILD__: JSON.stringify(buildStamp),
  },
  server: {
    host: true,
    port: 5173,
  },
  preview: {
    host: true,
    port: 4173,
  },
});
