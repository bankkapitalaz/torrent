#!/usr/bin/env node
/**
 * scripts/sync-spa.mjs
 * ------------------------------------------------------------------
 * Statik hostlarda dərin URL-lərin "hard refresh"-də 404 verməməsi üçün
 * `public/index.html` faylının surətlərini yaradır:
 *
 *   public/apply/index.html     →  /apply  və /apply/
 *   public/track/index.html     →  /track  və /track/
 *   public/account/index.html   →  /account və /account/
 *   public/404.html             →  naməlum yollar (SPA router ana səhifəni göstərir)
 *   public/_redirects           →  Cloudflare Pages / Netlify SPA fallback
 *   public/.nojekyll            →  GitHub Pages (underscore faylları bloklamasın)
 *
 * Bu fayllar həm Render Static Site, həm GitHub Pages, həm də Cloudflare
 * Pages üçün işləyir. Şablon dəyişəndə build zamanı yenidən yaradılır.
 */
import { copyFileSync, mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = resolve(__dirname, '..', 'public');
const SOURCE = resolve(PUBLIC_DIR, 'index.html');

if (!existsSync(SOURCE)) {
  console.error('[sync-spa] XƏTA: public/index.html tapılmadı.');
  process.exit(1);
}

const html = readFileSync(SOURCE, 'utf8');

const targets = [
  'apply/index.html',
  'track/index.html',
  'account/index.html',
  '404.html'
];

for (const rel of targets) {
  const out = resolve(PUBLIC_DIR, rel);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, html, 'utf8');
}

// Cloudflare Pages / Netlify: bütün yolları SPA-ya yönləndir (200 ilə)
writeFileSync(resolve(PUBLIC_DIR, '_redirects'), '/*    /index.html   200\n', 'utf8');

// GitHub Pages: Jekyll emalını söndür
writeFileSync(resolve(PUBLIC_DIR, '.nojekyll'), '', 'utf8');

// Köhnə admin.html surətinin yeri dəyişməyib — toxunulmur.
void copyFileSync;

console.log(`[sync-spa] ${targets.length} SPA giriş faylı + _redirects + .nojekyll yaradıldı.`);
