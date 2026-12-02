// Read the numbers a roll needs out of the Redux state, using the same
// formulas the sheet uses to display them.

export const ABILITIES = ['Strength', 'Dexterity', 'Constitution', 'Intelligence', 'Wisdom', 'Charisma'];

export const SKILLS = [
  ['Acrobatics', 'Dexterity'],
  ['Animal Handling', 'Wisdom'],
  ['Arcana', 'Intelligence'],
  ['Athletics', 'Strength'],
  ['Deception', 'Charisma'],
  ['History', 'Intelligence'],
  ['Insight', 'Wisdom'],
  ['Intimidation', 'Charisma'],
  ['Investigation', 'Intelligence'],
  ['Medicine', 'Wisdom'],
  ['Nature', 'Intelligence'],
  ['Perception', 'Wisdom'],
  ['Performance', 'Charisma'],
  ['Persuasion', 'Charisma'],
  ['Religion', 'Intelligence'],
  ['Sleight of Hand', 'Dexterity'],
  ['Stealth', 'Dexterity'],
  ['Survival', 'Wisdom']
];

const int = v => parseInt(v, 10) || 0;
const formValue = (state, form, field) =>
  state.form && state.form[form] && state.form[form].values
    ? state.form[form].values[field]
    : undefined;

export const proficiencyBonus = state => int(state.homePageReducer.classesReducer.proficiencyBonus);

export const abilityModifier = (state, ability) => int(state.attributesReducer[`${ability}Modifier`]);

export const skillBonus = (state, skill, ability) =>
  abilityModifier(state, ability) +
  int(formValue(state, 'skills', `${skill}OtherBonus`)) +
  (formValue(state, 'skills', `${skill}Proficient`) ? proficiencyBonus(state) : 0);

export const saveBonus = (state, ability) =>
  abilityModifier(state, ability) +
  int(formValue(state, 'savingThrows', `${ability}OtherBonus`)) +
  (formValue(state, 'savingThrows', `${ability}ThrowProficient`) ? proficiencyBonus(state) : 0);

export const initiativeBonus = state =>
  abilityModifier(state, 'Dexterity') + int(state.myFormReducer.initiativeBonus);

export const attacks = state =>
  Object.values(state.homePageReducer.attacksReducer.attacks || {}).map(attack => {
    const mod = attack.attribute ? abilityModifier(state, attack.attribute) : 0;
    const toHit = mod + (attack.proficient ? proficiencyBonus(state) : 0) + int(attack.otherBonus);
    const damageBonus = mod + int(attack.damageBonus);
    return {
      id: attack.id,
      name: attack.name || 'Unnamed attack',
      toHit,
      damageDice: attack.damageDice || '',
      damageBonus,
      damageType: attack.damageType || '',
      notes: attack.notes || ''
    };
  });

export const hitPoints = state => ({
  current: int(formValue(state, 'hitPoints', 'currentHp')),
  max: int(formValue(state, 'hitPoints', 'maxHp')),
  tempMax: int(formValue(state, 'hitPoints', 'tempMaxHp'))
});

export const characterName = state =>
  state.myFormReducer.characterName ||
  formValue(state, 'characterName', 'characterName') ||
  'Unnamed character';

export const classSummary = state =>
  Object.entries(state.homePageReducer.classesReducer.classes)
    .filter(([, value]) => int(value.level) > 0)
    .map(([name, value]) => `${name} ${value.level}`)
    .join(' / ');

// --- fuzzy name lookup -----------------------------------------------------

const distance = (a, b) => {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j += 1) dp[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
  }
  return dp[a.length][b.length];
};

const simplify = s => String(s || '').toLowerCase().replace(/[^a-z]/g, '');

/** Find a name by exact, prefix, then closest spelling (e.g. "persuation"). */
export const fuzzyFind = (query, names) => {
  const q = simplify(query);
  if (!q) return null;
  const exact = names.find(n => simplify(n) === q);
  if (exact) return exact;
  const prefix = names.filter(n => simplify(n).startsWith(q));
  if (prefix.length === 1) return prefix[0];
  const contains = names.filter(n => simplify(n).includes(q));
  if (contains.length === 1) return contains[0];
  let best = null;
  let bestScore = Infinity;
  names.forEach(n => {
    const score = distance(q, simplify(n));
    if (score < bestScore) {
      best = n;
      bestScore = score;
    }
  });
  return bestScore <= Math.max(2, Math.floor(q.length / 3)) ? best : null;
};

const ABILITY_ALIASES = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };

export const findAbility = query =>
  ABILITY_ALIASES[simplify(query).slice(0, 3)] && simplify(query).length <= 3
    ? ABILITY_ALIASES[simplify(query).slice(0, 3)]
    : fuzzyFind(query, ABILITIES);

export const findSkill = query => fuzzyFind(query, SKILLS.map(([name]) => name));
