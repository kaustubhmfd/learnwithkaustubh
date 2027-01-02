import fs from 'node:fs';
import path from 'node:path';

const SITE_ORIGIN = 'https://learnwithkaustubh.vercel.app';
const lastmod = new Date().toISOString().slice(0, 10);

/**
 * Single source of truth for canonical public indexable routes.
 * Excludes redirecting `/` and 404/internal routes.
 * Kept in sync with `PUBLIC_SITEMAP_ENTRIES` in `src/routing/router.ts`.
 */
const ROUTES = [
  { path: '/courses', changefreq: 'weekly', priority: '1.0' },
  { path: '/chord-dictionary', changefreq: 'weekly', priority: '0.9' },
  { path: '/scale-dictionary', changefreq: 'weekly', priority: '0.9' },
  { path: '/find-by-notes/chords', changefreq: 'weekly', priority: '0.9' },
  { path: '/find-by-notes/scales', changefreq: 'weekly', priority: '0.9' },
  { path: '/music-utilities', changefreq: 'weekly', priority: '0.8' },
  { path: '/music-utilities/key-finder', changefreq: 'weekly', priority: '0.9' },
  { path: '/music-utilities/bpm-finder', changefreq: 'weekly', priority: '0.9' },
  { path: '/music-utilities/time-signature-finder', changefreq: 'weekly', priority: '0.9' },
  { path: '/music-utilities/stem-separator', changefreq: 'weekly', priority: '0.8' },
  { path: '/mini-games', changefreq: 'weekly', priority: '0.8' },
  { path: '/mini-games/guess-the-instrument', changefreq: 'monthly', priority: '0.7' },
  { path: '/mini-games/guess-the-note', changefreq: 'monthly', priority: '0.7' },
  { path: '/mini-games/major-or-minor', changefreq: 'monthly', priority: '0.7' },
  { path: '/mini-games/find-the-key', changefreq: 'monthly', priority: '0.7' },
  { path: '/mini-games/build-the-chord', changefreq: 'monthly', priority: '0.7' },
];

const xmlLines = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...ROUTES.map(
    (entry) =>
      `  <url>\n    <loc>${SITE_ORIGIN}${entry.path}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <changefreq>${entry.changefreq}</changefreq>\n    <priority>${entry.priority}</priority>\n  </url>`
  ),
  '</urlset>',
  '',
];

const xml = xmlLines.join('\n');
const publicTarget = path.resolve(process.cwd(), 'public', 'sitemap.xml');
fs.writeFileSync(publicTarget, xml, 'utf8');
console.log(`Generated sitemap with ${ROUTES.length} canonical URLs at ${publicTarget}`);
