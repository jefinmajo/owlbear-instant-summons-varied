// Verifies the race/gender filter actually narrows the grid and persists.
// Requires `npm run dev:ui` on :5173.
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9488;
const sleep = ms => new Promise(r => setTimeout(r, ms));

const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', `--remote-debugging-port=${PORT}`,
  '--user-data-dir=' + path.join(ROOT, '.cache', 'filter-profile'),
  '--window-size=420,700', 'about:blank',
], { stdio: 'ignore' });

let ws;
for (let i = 0; i < 40; i++) {
  try {
    const r = await fetch(`http://127.0.0.1:${PORT}/json/list`);
    const l = await r.json();
    const p = l.find(t => t.type === 'page');
    if (p) { ws = p.webSocketDebuggerUrl; break; }
  } catch { /* retry */ }
  await sleep(250);
}

const sock = new WebSocket(ws);
await new Promise(r => { sock.onopen = r; });
let id = 0;
const pend = new Map();
sock.onmessage = e => {
  const m = JSON.parse(e.data);
  if (m.id && pend.has(m.id)) { const { res } = pend.get(m.id); pend.delete(m.id); res(m.result); }
};
const send = (method, params = {}) => new Promise(res => {
  const i = ++id; pend.set(i, { res }); sock.send(JSON.stringify({ id: i, method, params }));
});
const ev = async expr => {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) return { __error: r.exceptionDetails.text };
  return r.result.value;
};

await send('Page.enable');
await send('Runtime.enable');
await send('Page.navigate', { url: 'http://localhost:5173/preview.html?monster=Guard' });
await sleep(6000);

let bad = 0;
const check = (label, cond, detail = '') => {
  if (cond) console.log(`  PASS  ${label}`);
  else { console.log(`  FAIL  ${label} ${detail}`); bad++; }
};

console.log('\n== filter chips render ==');
const chips = await ev(`(() => {
  const race = [...document.querySelectorAll('#raceChips .chip')].map(c => c.textContent);
  const gender = [...document.querySelectorAll('#genderChips .chip')].map(c => c.textContent);
  return { race, gender, visible: !document.getElementById('traitFilters').hidden };
})()`);
check('filter panel visible', chips.visible === true);
check('race chips include Any', chips.race && chips.race[0] === 'Any', `(${chips.race})`);
check('gender chips include Any', chips.gender && chips.gender[0] === 'Any', `(${chips.gender})`);
check('race chips list real races', (chips.race || []).length > 2, `(${(chips.race || []).length})`);

console.log('\n== selecting a race narrows the grid ==');
// The grid is capped at PAGE_SIZE tiles, so compare the advertised counts
// rather than rendered tiles (which are 48 either way).
const before = await ev(`document.querySelector('.art-grid-header').textContent`);

const filtered = await ev(`(() => {
  const chips = [...document.querySelectorAll('#raceChips .chip')];
  const dwarf = chips.find(c => c.textContent === 'Dwarf');
  if (!dwarf) return { error: 'no Dwarf chip' };
  dwarf.click();
  return new Promise(r => setTimeout(() => r({
    header: document.querySelector('.art-grid-header').textContent,
    meta: window.__metadata.traitFilter,
    active: [...document.querySelectorAll('#raceChips .chip.active')].map(c => c.textContent),
  }), 700));
})()`);

const countIn = text => {
  const m = /(\d+)(?: of \d+)? alternates/.exec(text || '');
  return m ? Number(m[1]) : 0;
};
check('alternate count dropped after filtering',
  countIn(filtered.header) < countIn(before),
  `("${before}" -> "${filtered.header}")`);
check('filter persisted to metadata',
  filtered.meta && filtered.meta.race === 'Dwarf', `(${JSON.stringify(filtered.meta)})`);
check('Dwarf chip is active', (filtered.active || []).includes('Dwarf'));

console.log('\n== every visible alt matches the filter ==');
const names = await ev(`[...document.querySelectorAll('#artGrid .art-tile .art-tile-book')].map(e => e.textContent)`);
const official = names.filter(n => !/^Guard\w*\(\d+\)$/.test(n) && !n.startsWith('GuardD'));
const nonDwarf = names.filter(n => /^Guard\w+/.test(n) && !/Dwarf/i.test(n) && !/\(\d+\)$/.test(n));
// Official reprints legitimately ignore the filter.
console.log(`  visible labels: ${names.length}, e.g. ${names.slice(0, 4).join(' | ')}`);
check('no non-Dwarf alternates shown', nonDwarf.length === 0, `(${nonDwarf.join(', ')})`);

console.log('\n== gender filter combines with race ==');
const both = await ev(`(() => {
  const g = [...document.querySelectorAll('#genderChips .chip')].find(c => c.textContent === 'Female');
  if (!g) return { error: 'no Female chip' };
  g.click();
  return new Promise(r => setTimeout(() => r({
    header: document.querySelector('.art-grid-header').textContent,
    meta: window.__metadata.traitFilter,
  }), 700));
})()`);
check('gender persisted alongside race',
  both.meta && both.meta.race === 'Dwarf' && both.meta.gender === 'Female',
  `(${JSON.stringify(both.meta)})`);
check('combining filters narrows further', countIn(both.header) <= countIn(filtered.header), `("${filtered.header}" -> "${both.header}")`);

console.log('\n== clearing returns to everything ==');
const cleared = await ev(`(() => {
  const any = [...document.querySelectorAll('#raceChips .chip')].find(c => c.textContent === 'Any');
  any.click();
  const anyG = [...document.querySelectorAll('#genderChips .chip')].find(c => c.textContent === 'Any');
  anyG.click();
  return new Promise(r => setTimeout(() => r({
    header: document.querySelector('.art-grid-header').textContent,
    meta: window.__metadata.traitFilter,
  }), 800));
})()`);
check('clearing restores the full grid', countIn(cleared.header) >= countIn(before),
  `("${before}" -> "${cleared.header}")`);
check('metadata cleared', cleared.meta && !cleared.meta.race && !cleared.meta.gender,
  `(${JSON.stringify(cleared.meta)})`);

const png = await send('Page.captureScreenshot', { format: 'png' });
fs.writeFileSync(path.join(ROOT, '.cache', 'shots', 'filter-final.png'), Buffer.from(png.data, 'base64'));

chrome.kill();
console.log(bad === 0 ? '\nFilter works end to end.' : `\n${bad} check(s) failed.`);
process.exit(bad === 0 ? 0 : 1);
