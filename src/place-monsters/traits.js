// Extracts race and gender from TooManyTokens filenames.
//
// The library names files as <Monster><Variant><Race><Gender>, e.g.
//   AcolyteDarkDwarfFemale
//   GuardHumanMaleMelee (3)
//   BerserkerHalforcMale
//
// Spellings are inconsistent upstream (HalfOrc/Halforc, Halfling/Halfing), so
// matching is case-insensitive and alias-aware. Longer names are tested first so
// "Hobgoblin" does not match as "Goblin", and "HalfElf" not as "Elf".

// Canonical race -> the spellings seen in the library.
const RACE_ALIASES = [
  ['Dragonborn', ['dragonborn']],
  ['Lizardfolk', ['lizardfolk']],
  ['Changeling', ['changeling']],
  ['Halfling', ['halfling', 'halfing', 'haflling']],
  ['Tiefling', ['tiefling']],
  ['Hobgoblin', ['hobgoblin']],
  ['Half-Elf', ['halfelf', 'halfelf']],
  ['Half-Orc', ['halforc']],
  ['Duergar', ['duergar']],
  ['Bugbear', ['bugbear']],
  ['Aasimar', ['aasimar']],
  ['Goliath', ['goliath']],
  ['Firbolg', ['firbolg']],
  ['Tabaxi', ['tabaxi']],
  ['Genasi', ['genasi']],
  ['Tortle', ['tortle']],
  ['Satyr', ['satyr']],
  ['Gnome', ['gnome']],
  ['Dwarf', ['dwarf', 'dworf']],
  ['Human', ['human']],
  ['Kobold', ['kobold']],
  ['Gnoll', ['gnoll']],
  ['Kenku', ['kenku']],
  ['Elf', ['elf']],
  ['Orc', ['orc']],
  ['Drow', ['drow']],
  ['Goblin', ['goblin']],
];

// Longest alias first, so a longer race always wins over a substring of it.
const RACE_MATCHERS = RACE_ALIASES
  .flatMap(([race, aliases]) => aliases.map(a => ({ race, alias: a })))
  .sort((a, b) => b.alias.length - a.alias.length);

const GENDER_ALIASES = [
  ['Female', 'female'],
  ['Male', 'male'],
];

// All races that can appear in a filter, in a stable display order.
export const RACES = RACE_ALIASES.map(([race]) => race).sort((a, b) => a.localeCompare(b));

export const GENDERS = ['Female', 'Male'];

// Reads race/gender out of a token name or family prefix.
// Returns { race, gender } where either may be null.
export function traitsOf(text) {
  if (typeof text !== 'string' || text.length === 0) {
    return { race: null, gender: null };
  }
  const lower = text.toLowerCase();

  let race = null;
  for (const { race: canonical, alias } of RACE_MATCHERS) {
    if (lower.includes(alias)) { race = canonical; break; }
  }

  let gender = null;
  for (const [canonical, alias] of GENDER_ALIASES) {
    if (lower.includes(alias)) { gender = canonical; break; }
  }

  return { race, gender };
}

// True when an option satisfies a filter. A null/absent filter field means
// "any", so it always passes.
export function matchesFilter(traits, filter) {
  if (!filter) return true;
  if (filter.race && traits.race !== filter.race) return false;
  if (filter.gender && traits.gender !== filter.gender) return false;
  return true;
}

// Which races/genders are actually available for a set of options, so the UI
// only offers choices that lead somewhere.
export function availableTraits(options) {
  const races = new Set();
  const genders = new Set();
  for (const option of options) {
    const t = option.traits || traitsOf(option.name);
    if (t.race) races.add(t.race);
    if (t.gender) genders.add(t.gender);
  }
  return {
    races: RACES.filter(r => races.has(r)),
    genders: GENDERS.filter(g => genders.has(g)),
  };
}
