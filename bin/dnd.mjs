#!/usr/bin/env node
// Drive the running character sheet: 3D dice rolls, damage and healing.
// Talks to the app's local control API (127.0.0.1:${DND_CONTROL_PORT:-47823}).

const PORT = parseInt(process.env.DND_CONTROL_PORT, 10) || 47823;
const BASE = `http://127.0.0.1:${PORT}`;

const USAGE = `Usage: dnd <command> [args]

  dnd attack <name> [--adv|--dis]     attack roll + damage, e.g. dnd attack rapier --adv
  dnd check <skill|ability> [--adv|--dis]   e.g. dnd check persuasion, dnd check str
  dnd save <ability> [--adv|--dis]    saving throw, e.g. dnd save dex
  dnd init [--adv|--dis]              initiative
  dnd roll <notation> [label...]      any dice, e.g. dnd roll 2d6+3 Fireball
  dnd damage <amount> [type]          take damage, e.g. dnd damage 7 slashing
  dnd heal <amount>                   regain hit points
  dnd status                          character summary
  add --json to any command for raw JSON

The character sheet app must be running.`;

const call = async (method, path, body) => {
  let res;
  try {
    res = await fetch(BASE + path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined
    });
  } catch (e) {
    throw new Error(`Can't reach the character sheet on ${BASE}. Is the app running?`);
  }
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data.result;
};

const args = process.argv.slice(2);
const json = args.includes('--json');
const flags = new Set(args.filter(a => a.startsWith('--')));
const rest = args.filter(a => !a.startsWith('--'));
const mode = flags.has('--adv') || flags.has('--advantage') ? 'advantage' : flags.has('--dis') || flags.has('--disadvantage') ? 'disadvantage' : 'normal';
const [command, ...params] = rest;

const sign = n => (n >= 0 ? `+${n}` : `${n}`);

const printStatus = c => {
  console.log(`${c.name} — ${c.classes}  (proficiency ${sign(c.proficiencyBonus)})`);
  console.log(`HP ${c.hp.current}/${c.hp.max}   Initiative ${sign(c.initiative)}`);
  console.log(`Abilities: ${Object.entries(c.abilities).map(([k, v]) => `${k.slice(0, 3)} ${sign(v)}`).join('  ')}`);
  console.log(`Saves:     ${Object.entries(c.saves).map(([k, v]) => `${k.slice(0, 3)} ${sign(v)}`).join('  ')}`);
  console.log(`Skills:    ${Object.entries(c.skills).map(([k, v]) => `${k} ${sign(v)}`).join(', ')}`);
  console.log(`Attacks:   ${c.attacks.map(a => `${a.name} ${sign(a.toHit)} (${a.damage})`).join(', ') || 'none'}`);
};

const main = async () => {
  let result;
  switch (command) {
    case 'attack':
    case 'a':
      result = await call('POST', '/attack', { name: params.join(' '), mode });
      break;
    case 'check':
    case 'c':
    case 'skill':
      result = await call('POST', '/check', { name: params.join(' '), mode });
      break;
    case 'save':
    case 's':
      result = await call('POST', '/check', { name: params.join(' '), kind: 'save', mode });
      break;
    case 'init':
    case 'initiative':
      result = await call('POST', '/check', { name: 'initiative', kind: 'initiative', mode });
      break;
    case 'roll':
    case 'r':
      if (!params[0]) throw new Error('Give dice notation, e.g. dnd roll 2d6+3');
      result = await call('POST', '/roll', { notation: params[0], label: params.slice(1).join(' ') || undefined });
      break;
    case 'damage':
    case 'dmg':
    case 'hit':
      result = await call('POST', '/damage', { amount: parseInt(params[0], 10), type: params.slice(1).join(' ') || undefined });
      break;
    case 'heal':
      result = await call('POST', '/heal', { amount: parseInt(params[0], 10) });
      break;
    case 'status':
    case 'sheet':
      result = await call('GET', '/character');
      if (!json) return printStatus(result);
      break;
    default:
      console.log(USAGE);
      process.exitCode = command ? 1 : 0;
      return undefined;
  }
  console.log(json ? JSON.stringify(result, null, 2) : result.text);
  return undefined;
};

main().catch(e => {
  console.error(`dnd: ${e.message}`);
  process.exitCode = 1;
});
