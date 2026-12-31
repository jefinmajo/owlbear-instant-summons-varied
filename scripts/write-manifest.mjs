// Writes dist/manifest.json with fully qualified asset URLs, plus a versioned
// copy that bypasses CDN caching.
//
// GitHub Pages serves everything with `Cache-Control: max-age=600`, and Owlbear
// honours it. That means a freshly deployed manifest can keep reporting the old
// version for up to ten minutes, which looks exactly like a failed deploy.
//
// Two mitigations, both written here:
//   dist/manifest.json          - the stable URL (still subject to the 10 min cache)
//   dist/manifest-v<version>.json - a unique URL per release, so the CDN has
//                                 never seen it and must fetch fresh
//
// The versioned file is also referenced from dist/index.html as a meta tag, so
// there is always a way to confirm what is actually deployed.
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

// Stable URL.
fs.writeFileSync(path.join(DIST, 'manifest.json'), body);

// Versioned URL: a path the CDN has never cached, so it always serves fresh.
const version = String(out.version || '0.0.0').replace(/[^A-Za-z0-9._-]/g, '');
const versionedName = `manifest-v${version}.json`;
fs.writeFileSync(path.join(DIST, versionedName), body);

console.log(`wrote manifest.json (v${version})`);
console.log(`  background_url: ${out.background_url}`);
console.log(`  icon:           ${out.icon}`);
console.log(`wrote ${versionedName} (cache-busting URL for this release)`);
if (base) {
  console.log(`\ncache-proof manifest URL for this release:`);
  console.log(`  ${base}/${versionedName}`);
}
