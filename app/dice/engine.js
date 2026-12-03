// Dice notation parsing and rolling. Pure functions, no DOM.

// Unbiased integer in [1, sides] from the platform CSPRNG.
export const rollDie = sides => {
  const buf = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / sides) * sides;
  let x;
  do {
    crypto.getRandomValues(buf);
    [x] = buf;
  } while (x >= limit);
  return (x % sides) + 1;
};

const SUPPORTED = [4, 6, 8, 10, 12, 20, 100];

/**
 * Parse "2d6+1d4+3", "d20-1", "4" into terms.
 * Returns [{ count, sides, sign }] for dice and [{ value, sign }] for constants.
 */
export const parseNotation = input => {
  const text = String(input || '')
    .toLowerCase()
    .replace(/\s+/g, '');
  if (!text) throw new Error('Empty dice notation');
  const termRe = /([+-]?)(\d*)d(\d+)|([+-]?)(\d+)/gy;
  const terms = [];
  let match;
  let consumed = 0;
  termRe.lastIndex = 0;
  // eslint-disable-next-line no-cond-assign
  while ((match = termRe.exec(text))) {
    if (match[0] === '') break;
    consumed = termRe.lastIndex;
    if (match[3] !== undefined) {
      const count = match[2] === '' ? 1 : parseInt(match[2], 10);
      const sides = parseInt(match[3], 10);
      if (!SUPPORTED.includes(sides)) {
        throw new Error(`Unsupported die d${sides} (use d4/d6/d8/d10/d12/d20/d100)`);
      }
      if (count < 1 || count > 20) throw new Error('Roll between 1 and 20 dice per term');
      terms.push({ count, sides, sign: match[1] === '-' ? -1 : 1 });
    } else {
      terms.push({ value: parseInt(match[5], 10), sign: match[4] === '-' ? -1 : 1 });
    }
  }
  if (consumed !== text.length || terms.length === 0) {
    throw new Error(`Can't read dice notation "${input}"`);
  }
  return terms;
};

export const formatModifier = n => (n >= 0 ? `+${n}` : `${n}`);

/**
 * Roll a notation. `group` tags the dice so the 3D tray can colour them
 * (e.g. 'attack' vs 'damage'). `doubleDice` doubles dice counts (crits).
 */
export const rollNotation = (notation, { group = 'main', doubleDice = false } = {}) => {
  const terms = parseNotation(notation);
  const dice = [];
  let modifier = 0;
  terms.forEach(term => {
    if (term.sides) {
      const count = doubleDice ? term.count * 2 : term.count;
      for (let i = 0; i < count; i += 1) {
        dice.push({ sides: term.sides, value: rollDie(term.sides), sign: term.sign, group, kept: true });
      }
    } else {
      modifier += term.sign * term.value;
    }
  });
  const total = dice.reduce((sum, d) => sum + d.sign * d.value, 0) + modifier;
  return { notation, dice, modifier, total };
};

/**
 * A d20 test with advantage/disadvantage. Returns both dice, marking the
 * dropped one, plus the natural result.
 */
export const rollD20 = (bonus, mode = 'normal') => {
  const first = rollDie(20);
  const dice = [{ sides: 20, value: first, sign: 1, group: 'd20', kept: true }];
  let natural = first;
  if (mode === 'advantage' || mode === 'disadvantage') {
    const second = rollDie(20);
    dice.push({ sides: 20, value: second, sign: 1, group: 'd20', kept: true });
    const keepFirst = mode === 'advantage' ? first >= second : first <= second;
    natural = keepFirst ? first : second;
    dice[keepFirst ? 1 : 0].kept = false;
  }
  return {
    dice,
    natural,
    bonus,
    total: natural + bonus,
    crit: natural === 20,
    fumble: natural === 1
  };
};

export const normaliseMode = mode => {
  const m = String(mode || 'normal').toLowerCase();
  if (['adv', 'advantage', 'a'].includes(m)) return 'advantage';
  if (['dis', 'disadv', 'disadvantage', 'd'].includes(m)) return 'disadvantage';
  return 'normal';
};
