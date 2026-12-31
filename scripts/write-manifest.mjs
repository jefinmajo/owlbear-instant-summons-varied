// Writes dist/manifest.json with fully qualified asset URLs.
//
// Note on caching: GitHub Pages serves every file with a fixed
// `Cache-Control: max-age=600` and does not allow overriding it (no `_headers`
// support). So after a deploy, clients can serve a stale manifest for up to ten
// minutes. There is no static-file workaround; it self-heals.
//
// A per-release copy (manifest-v<version>.json) is also written. It is not
// needed for normal use - the stable manifest.json is always the one to link -
// but it gives a guaranteed-fresh URL when you want to confirm a deploy
// immediately without waiting out the cache.
//
// Usage (run after `npm run build`):
//   node scripts/write-manifest.mjs https://user.github.io/repo

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TEMPLATE = path.join(ROOT, 'public', 'manifest.json');
const DIST = path.join(ROOT, 'dist');

const base = (process.argv[2] || '').replace(/\/+$/, '');

if (!fs.existsSync(DIST)) {
  console.error('dist/ not found - run `npm run build` first.');
  process.exit(1);
}

const template = JSON.parse(fs.readFileSync(TEMPLATE, 'utf8'));

function resolveAsset(value) {
  if (!value) return value;
  if (/^https?:\/\//i.test(value)) return value;
  const clean = value.replace(/^\//, '');
  return base ? `${base}/${clean}` : clean;
}

const out = { ...template };
out.background_url = resolveAsset(template.background_url);
out.icon = resolveAsset(template.icon);

const body = JSON.stringify(out, null, 2) + '\n';

fs.writeFileSync(path.join(DIST, 'manifest.json'), body);

const version = String(out.version || '0.0.0').replace(/[^A-Za-z0-9._-]/g, '');
fs.writeFileSync(path.join(DIST, `manifest-v${version}.json`), body);

console.log(`wrote manifest.json (v${version})`);
console.log(`  background_url: ${out.background_url}`);
console.log(`  icon:           ${out.icon}`);
if (base) {
  console.log(`\nlink this (always current):`);
  console.log(`  ${base}/manifest.json`);
  console.log(`note: GitHub Pages caches for up to 10 min after a deploy.`);
}

