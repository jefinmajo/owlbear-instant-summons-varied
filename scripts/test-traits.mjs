// Tests race/gender extraction from TooManyTokens filenames.
// Run: node scripts/test-traits.mjs
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const modPath = path.join(ROOT, '.cache', 'traits.test.mjs');
fs.mkdirSync(path.dirname(modPath), { recursive: true });
fs.copyFileSync(path.join(ROOT, 'src/place-monsters/traits.js'), modPath);
const { traitsOf, matchesFilter, availableTraits, RACES, GENDERS } =
  await import('file://' + modPath.replace(/\\/g, '/'));

let failures = 0;
function check(label, cond, detail = '') {
  if (cond) console.log(`  PASS  ${label}`);
  else { console.log(`  FAIL  ${label} ${detail}`); failures++; }
}

console.log('\n== parsing real filenames ==');
{
  const cases = [
    ['AcolyteDarkDwarfFemale', 'Dwarf', 'Female'],
    ['AcolyteFireTieflingMale', 'Tiefling', 'Male'],
    ['VeteranHumanMaleMelee', 'Human', 'Male'],
    ['GuardDwarfFemaleRanged', 'Dwarf', 'Female'],
    ['BerserkerHalforcMale', 'Half-Orc', 'Male'],
    ['PriestLightHumanFemale', 'Human', 'Female'],
    ['KnightHalfElfMale', 'Half-Elf', 'Male'],
    ['ThugGoblinFemale', 'Goblin', 'Female'],
  ];
  for (const [name, race, gender] of cases) {
    const t = traitsOf(name);
    check(`${name} -> ${race}/${gender}`,
      t.race === race && t.gender === gender,
      `(got ${t.race}/${t.gender})`);
  }
}

console.log('\n== longest match wins ==');
{
  // "Hobgoblin" must not be read as "Goblin".
  check('Hobgoblin is not Goblin', traitsOf('HobgoblinWarriorMale').race === 'Hobgoblin',
    `(got ${traitsOf('HobgoblinWarriorMale').race})`);
  // "HalfElf" must not be read as "Elf".
  check('HalfElf is not Elf', traitsOf('AcolyteHalfElfMale').race === 'Half-Elf',
    `(got ${traitsOf('AcolyteHalfElfMale').race})`);
  // "HalfOrc" must not be read as "Orc".
  check('HalfOrc is not Orc', traitsOf('BerserkerHalfOrcMale').race === 'Half-Orc',
    `(got ${traitsOf('BerserkerHalfOrcMale').race})`);
  check('Dragonborn is not Orc', traitsOf('AcolyteDarkDragonborn').race === 'Dragonborn',
    `(got ${traitsOf('AcolyteDarkDragonborn').race})`);
  check('Lizardfolk is not Lizard', traitsOf('LizardfolkShamanMale').race === 'Lizardfolk',
    `(got ${traitsOf('LizardfolkShamanMale').race})`);
}

console.log('\n== spelling variants ==');
{
  check('Halforc (lowercase o) parses', traitsOf('BerserkerHalforcFemale').race === 'Half-Orc');
  check('Halfing typo parses as Halfling', traitsOf('RogueHalfingMale').race === 'Halfling',
    `(got ${traitsOf('RogueHalfingMale').race})`);
  check('case-insensitive', traitsOf('guardhumANmale').race === 'Human');
}

console.log('\n== no traits ==');
{
  for (const name of ['AdultRedDragon', 'Aboleth', 'AarakocraArcticTern', 'Ogre', '']) {
    const t = traitsOf(name);
    check(`"${name}" yields no traits`, t.race === null && t.gender === null,
      `(got ${t.race}/${t.gender})`);
  }
}

console.log('\n== filtering ==');
{
  const t = { race: 'Dwarf', gender: 'Female' };
  check('null filter matches everything', matchesFilter(t, null) === true);
  check('empty filter matches everything', matchesFilter(t, {}) === true);
  check('matching race passes', matchesFilter(t, { race: 'Dwarf' }) === true);
  check('mismatched race fails', matchesFilter(t, { race: 'Elf' }) === false);
  check('matching gender passes', matchesFilter(t, { gender: 'Female' }) === true);
  check('mismatched gender fails', matchesFilter(t, { gender: 'Male' }) === false);
  check('both must match', matchesFilter(t, { race: 'Dwarf', gender: 'Male' }) === false);
  check('untagged token passes a race filter only when it has no traits',
    matchesFilter({ race: null, gender: null }, { race: 'Dwarf' }) === false);
}

console.log('\n== available traits ==');
{
  const opts = [
    { name: 'A_DwarfFemale', traits: { race: 'Dwarf', gender: 'Female' } },
    { name: 'B_ElfMale', traits: { race: 'Elf', gender: 'Male' } },
    { name: 'C_Plain', traits: { race: null, gender: null } },
  ];
  const a = availableTraits(opts);
  check('races limited to what exists', JSON.stringify(a.races) === JSON.stringify(['Dwarf', 'Elf']),
    `(got ${a.races})`);
  check('genders limited to what exists', JSON.stringify(a.genders) === JSON.stringify(['Female', 'Male']),
    `(got ${a.genders})`);

  const empty = availableTraits([{ name: 'X', traits: { race: null, gender: null } }]);
  check('no traits -> empty lists', empty.races.length === 0 && empty.genders.length === 0);
}

console.log('\n== coverage against the shipped index ==');
{
  const index = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/token-variants.json'), 'utf8'));
  const prefixes = new Set();
  for (const families of Object.values(index.variety)) {
    for (const [prefix] of families) prefixes.add(prefix);
  }
  let withRace = 0;
  let withGender = 0;
  for (const p of prefixes) {
    const t = traitsOf(p);
    if (t.race) withRace++;
    if (t.gender) withGender++;
  }
  const pct = n => ((n / prefixes.size) * 100).toFixed(0);
  console.log(`  ${prefixes.size} prefixes: ${withRace} with race (${pct(withRace)}%), ${withGender} with gender (${pct(withGender)}%)`);
  check('race parsed for most prefixes', withRace / prefixes.size > 0.6);
  check('gender parsed for most prefixes', withGender / prefixes.size > 0.55);
  check('canonical race list is sane', RACES.length > 15, `(${RACES.length})`);
  check('genders are Female/Male', GENDERS.length === 2);
}

console.log(failures === 0 ? '\nTrait parsing is correct.' : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
