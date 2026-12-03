// The roll/damage API. Exposed on window.dndControl so the main process
// (HTTP control server -> CLI / MCP) can drive it with executeJavaScript.
import { rollNotation, rollD20, rollDie, normaliseMode, formatModifier, parseNotation } from './engine';
import {
  ABILITIES,
  SKILLS,
  abilityModifier,
  attacks,
  characterName,
  classSummary,
  findAbility,
  findSkill,
  fuzzyFind,
  hitPoints,
  initiativeBonus,
  proficiencyBonus,
  saveBonus,
  skillBonus
} from './character';

const listeners = new Set();
export const onEvent = fn => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const emit = event => {
  // Last roll's text, for checks over the debug port.
  if (event.type === 'roll') window.dndLastRoll = event.result.text;
  listeners.forEach(fn => fn(event));
};

// Advantage/disadvantage chosen in the panel, used by the next d20 roll from
// the panel or a double-click on the sheet.
let pendingMode = 'normal';
const modeListeners = new Set();
export const getMode = () => pendingMode;
export const setMode = mode => {
  pendingMode = normaliseMode(mode);
  modeListeners.forEach(fn => fn(pendingMode));
};
export const onMode = fn => {
  modeListeners.add(fn);
  return () => modeListeners.delete(fn);
};
/** The pending mode, reset to normal: it applies to one roll. */
export const takeMode = () => {
  const mode = pendingMode;
  if (mode !== 'normal') setMode('normal');
  return mode;
};

const store = () => document.store;

// Things to do once a roll's dice have landed (keyed by the result object,
// which itself must stay plain JSON for the control API).
export const afterReveal = new WeakMap();
const state = () => store().getState();

const modeNote = mode => (mode === 'normal' ? '' : ` (${mode})`);

const d20Test = ({ label, kind, bonus, mode }) => {
  const m = normaliseMode(mode);
  const roll = rollD20(bonus, m);
  const result = {
    kind,
    label,
    mode: m,
    natural: roll.natural,
    bonus,
    total: roll.total,
    crit: roll.crit,
    fumble: roll.fumble,
    dice: roll.dice,
    text: `${label}${modeNote(m)}: ${roll.total} (d20 ${roll.dice.map(d => d.value).join('/')}${m === 'normal' ? '' : ` → ${roll.natural}`} ${formatModifier(bonus)})${roll.crit ? ' — natural 20!' : ''}${roll.fumble ? ' — natural 1!' : ''}`
  };
  emit({ type: 'roll', result });
  return result;
};

export const rollCheck = ({ name, kind, mode } = {}) => {
  const s = state();
  const k = String(kind || '').toLowerCase();
  if (k === 'initiative' || /^init/i.test(name || '')) {
    return d20Test({ label: 'Initiative', kind: 'initiative', bonus: initiativeBonus(s), mode });
  }
  if (k === 'save' || k === 'saving throw') {
    const ability = findAbility(name);
    if (!ability) throw new Error(`Unknown saving throw "${name}"`);
    return d20Test({ label: `${ability} save`, kind: 'save', bonus: saveBonus(s, ability), mode });
  }
  if (k !== 'ability') {
    const skill = findSkill(name);
    if (skill) {
      const ability = SKILLS.find(([n]) => n === skill)[1];
      return d20Test({ label: `${skill} (${ability.slice(0, 3)})`, kind: 'skill', bonus: skillBonus(s, skill, ability), mode });
    }
  }
  const ability = findAbility(name);
  if (ability) {
    return d20Test({ label: `${ability} check`, kind: 'ability', bonus: abilityModifier(s, ability), mode });
  }
  throw new Error(`Unknown check "${name}". Try a skill (${SKILLS.map(([n]) => n).join(', ')}), an ability, a save or initiative.`);
};

export const rollAttack = ({ name, mode } = {}) => {
  const s = state();
  const list = attacks(s);
  if (!list.length) throw new Error('This character has no attacks on the sheet');
  const picked = name ? fuzzyFind(name, list.map(a => a.name)) : list[0].name;
  const attack = list.find(a => a.name === picked);
  if (!attack) throw new Error(`No attack called "${name}". Attacks: ${list.map(a => a.name).join(', ')}`);

  const m = normaliseMode(mode);
  const toHit = rollD20(attack.toHit, m);
  let damage = null;
  if (attack.damageDice) {
    parseNotation(attack.damageDice);
    damage = rollNotation(attack.damageDice, { group: 'damage', doubleDice: toHit.crit });
    damage.total += attack.damageBonus;
    damage.modifier += attack.damageBonus;
    if (damage.total < 1 && !toHit.fumble) damage.total = 1;
  }
  const result = {
    kind: 'attack',
    label: attack.name,
    mode: m,
    natural: toHit.natural,
    bonus: attack.toHit,
    total: toHit.total,
    crit: toHit.crit,
    fumble: toHit.fumble,
    dice: [...toHit.dice, ...(damage ? damage.dice : [])],
    damage: damage
      ? {
          total: damage.total,
          notation: `${toHit.crit ? attack.damageDice.replace(/(\d*)d/g, (m0, c) => `${(parseInt(c || '1', 10)) * 2}d`) : attack.damageDice}${formatModifier(attack.damageBonus)}`,
          rolls: damage.dice.map(d => d.value),
          type: attack.damageType
        }
      : null,
    text: ''
  };
  result.text =
    `${attack.name}${modeNote(m)}: ${toHit.crit ? 'CRITICAL HIT' : toHit.fumble ? 'natural 1, miss' : `${toHit.total} to hit`}` +
    ` (d20 ${toHit.dice.map(d => d.value).join('/')} ${formatModifier(attack.toHit)})` +
    (damage && !toHit.fumble
      ? `; damage ${damage.total} ${attack.damageType} (${result.damage.notation}: ${result.damage.rolls.join('+')}${formatModifier(attack.damageBonus)})`
      : '');
  emit({ type: 'roll', result });
  return result;
};

export const rollDice = ({ notation, label } = {}) => {
  const r = rollNotation(notation || 'd20');
  const single20 = r.dice.length === 1 && r.dice[0].sides === 20;
  if (single20) r.dice[0].group = 'd20';
  const result = {
    kind: 'dice',
    label: label || notation,
    notation,
    total: r.total,
    natural: single20 ? r.dice[0].value : null,
    crit: single20 && r.dice[0].value === 20,
    fumble: single20 && r.dice[0].value === 1,
    dice: r.dice,
    modifier: r.modifier,
    text: `${label ? `${label} ` : ''}${notation}: ${r.total} (${r.dice.map(d => (d.sign < 0 ? `-${d.value}` : d.value)).join(' + ')}${r.modifier ? ` ${formatModifier(r.modifier)}` : ''})`
  };
  emit({ type: 'roll', result });
  return result;
};

const setCurrentHp = value =>
  store().dispatch({
    type: '@@redux-form/CHANGE',
    meta: { form: 'hitPoints', field: 'currentHp', touch: false, persistentSubmitErrors: false },
    payload: String(value)
  });

export const applyDamage = ({ amount, type } = {}) => {
  const n = Math.max(0, parseInt(amount, 10) || 0);
  const hp = hitPoints(state());
  const next = Math.max(0, hp.current - n);
  emit({ type: 'damage-source', amount: n, damageType: type || '' });
  setCurrentHp(next);
  return { before: hp.current, after: next, max: hp.max, text: `Took ${n}${type ? ` ${type}` : ''} damage: ${hp.current} → ${next} / ${hp.max} HP${next === 0 ? ' — down!' : ''}` };
};

export const heal = ({ amount } = {}) => {
  const n = Math.max(0, parseInt(amount, 10) || 0);
  const hp = hitPoints(state());
  const cap = hp.max + (hp.tempMax || 0) || hp.current + n;
  const next = Math.min(cap, hp.current + n);
  setCurrentHp(next);
  return { before: hp.current, after: next, max: hp.max, text: `Healed ${next - hp.current}: ${hp.current} → ${next} / ${hp.max} HP` };
};

// Spellcasting ability per class (as the spells page uses).
const CASTING = { Bard: 'Charisma', Cleric: 'Wisdom', Druid: 'Wisdom', Paladin: 'Charisma', Ranger: 'Wisdom', Sorcerer: 'Charisma', Warlock: 'Charisma', Wizard: 'Intelligence' };

export const spellcasting = s => {
  const classes = s.homePageReducer.classesReducer.classes;
  return Object.keys(CASTING)
    .filter(name => classes[name] && parseInt(classes[name].level, 10) > 0)
    .map(name => {
      const ability = CASTING[name];
      const attack = proficiencyBonus(s) + abilityModifier(s, ability);
      return { className: name, ability, attack, saveDc: 8 + attack };
    });
};

export const rollSpellAttack = ({ className, mode } = {}) => {
  const list = spellcasting(state());
  if (!list.length) throw new Error('This character has no spellcasting class');
  const caster = (className && list.find(c => c.className.toLowerCase() === String(className).toLowerCase())) || list[0];
  return d20Test({ label: `${caster.className} spell attack`, kind: 'spell attack', bonus: caster.attack, mode });
};

/** Death saving throw: 10+ succeeds, 1 counts twice as failed, 20 regains 1 HP. */
export const rollDeathSave = () => {
  const s = store();
  const roll = rollD20(0, 'normal');
  const n = roll.natural;
  let outcome;
  if (n === 20) {
    outcome = 'natural 20: back up with 1 HP!';
    setCurrentHp(1);
    ['success', 'failure'].forEach(kind => {
      const count = s.getState().homePageReducer.deathSavesReducer[kind];
      // The tracker counts modulo 4: step it round to zero.
      for (let i = count; i % 4 !== 0; i += 1) s.dispatch({ type: 'MODULATE_DEATH_SAVES', save: kind });
    });
  } else if (n >= 10) {
    outcome = 'success';
    s.dispatch({ type: 'MODULATE_DEATH_SAVES', save: 'success' });
  } else {
    outcome = n === 1 ? 'natural 1: two failures' : 'failure';
    s.dispatch({ type: 'MODULATE_DEATH_SAVES', save: 'failure' });
    if (n === 1) s.dispatch({ type: 'MODULATE_DEATH_SAVES', save: 'failure' });
  }
  const saves = s.getState().homePageReducer.deathSavesReducer;
  const result = {
    kind: 'death save',
    label: 'Death save',
    mode: 'normal',
    natural: n,
    bonus: 0,
    total: n,
    crit: n === 20,
    fumble: n === 1,
    dice: roll.dice,
    outcome,
    text: `Death save: ${n} — ${outcome} (successes ${saves.success}/3, failures ${saves.failure}/3)`
  };
  emit({ type: 'roll', result });
  return result;
};

export const hitDicePool = s => {
  const classes = s.homePageReducer.classesReducer.classes;
  const spent = s.homePageReducer.hitDiceReducer;
  const pool = {};
  Object.values(classes).forEach(c => {
    const level = parseInt(c.level, 10) || 0;
    if (level > 0) pool[c.hitDie] = (pool[c.hitDie] || 0) + level;
  });
  Object.keys(pool).forEach(die => {
    pool[die] += parseInt(spent[die], 10) || 0; // spent dice are stored as negatives
  });
  return pool;
};

/** Spend one hit die (short rest): roll it + Con, heal that much. */
export const spendHitDie = ({ die } = {}) => {
  const s = state();
  const pool = hitDicePool(s);
  const available = Object.keys(pool).filter(d => pool[d] > 0);
  const chosen = die && available.indexOf(die) !== -1 ? die : available.sort((a, b) => parseInt(b.slice(1), 10) - parseInt(a.slice(1), 10))[0];
  if (!chosen) throw new Error('No hit dice left; a long rest restores them');
  const con = abilityModifier(s, 'Constitution');
  const sides = parseInt(chosen.slice(1), 10);
  const value = rollDie(sides);
  const amount = Math.max(1, value + con);
  store().dispatch({ type: 'DECREMENT_HIT_DIE_VALUE', die: chosen });
  const result = {
    kind: 'hit die',
    label: `Hit die (${chosen})`,
    total: amount,
    natural: null,
    dice: [{ sides, value, sign: 1, group: 'main', kept: true }],
    modifier: con,
    text: ''
  };
  // Heal once the dice have landed.
  afterReveal.set(result, () => heal({ amount }));
  emit({ type: 'roll', result });
  result.text = `Spent a ${chosen} hit die: ${value} ${formatModifier(con)} = ${amount} HP (${pool[chosen] - 1} ${chosen} left)`;
  return result;
};

export const hitDiceLeft = () => hitDicePool(state());

export const summary = () => {
  const s = state();
  return {
    name: characterName(s),
    classes: classSummary(s),
    proficiencyBonus: proficiencyBonus(s),
    hp: hitPoints(s),
    initiative: initiativeBonus(s),
    abilities: ABILITIES.reduce((o, a) => ({ ...o, [a]: abilityModifier(s, a) }), {}),
    saves: ABILITIES.reduce((o, a) => ({ ...o, [a]: saveBonus(s, a) }), {}),
    skills: SKILLS.reduce((o, [n, a]) => ({ ...o, [n]: skillBonus(s, n, a) }), {}),
    attacks: attacks(s).map(a => ({
      name: a.name,
      toHit: a.toHit,
      damage: a.damageDice ? `${a.damageDice}${formatModifier(a.damageBonus)} ${a.damageType}`.trim() : ''
    }))
  };
};

// Wrap so callers over executeJavaScript always get JSON, errors included.
const safe = fn => args => {
  try {
    return { ok: true, result: fn(args || {}) };
  } catch (e) {
    return { ok: false, error: e.message };
  }
};

export const install = () => {
  window.dndControl = {
    summary: safe(summary),
    check: safe(rollCheck),
    attack: safe(rollAttack),
    roll: safe(rollDice),
    damage: safe(applyDamage),
    heal: safe(heal),
    spellAttack: safe(rollSpellAttack),
    deathSave: safe(rollDeathSave),
    hitDie: safe(spendHitDie)
  };
};
