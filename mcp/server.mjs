#!/usr/bin/env node
// MCP server (stdio) for the running character sheet: rolls show as 3D dice
// in the app, with sounds and effects. Talks to the app's local control API.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

const PORT = parseInt(process.env.DND_CONTROL_PORT, 10) || 47823;
const BASE = `http://127.0.0.1:${PORT}`;

const call = async (method, path, body) => {
  let res;
  try {
    res = await fetch(BASE + path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined
    });
  } catch (e) {
    throw new Error(`Can't reach the character sheet app on ${BASE}. Ask the user to open it.`);
  }
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data.result;
};

const reply = async fn => {
  try {
    const result = await fn();
    return {
      content: [{ type: 'text', text: result.text || JSON.stringify(result, null, 2) }],
      structuredContent: result
    };
  } catch (e) {
    return { content: [{ type: 'text', text: e.message }], isError: true };
  }
};

const mode = z
  .enum(['normal', 'advantage', 'disadvantage'])
  .default('normal')
  .describe('Roll two d20s and keep the higher (advantage) or lower (disadvantage)');

const server = new McpServer({ name: 'dnd-character-sheet', version: '1.0.0' });

server.registerTool(
  'get_character',
  {
    title: 'Get character',
    description: 'Summary of the character open in the sheet: HP, ability modifiers, saves, skill bonuses and attacks.',
    inputSchema: {}
  },
  () => reply(() => call('GET', '/character'))
);

server.registerTool(
  'roll_attack',
  {
    title: 'Roll attack',
    description:
      "Roll an attack from the character's Attacks list: d20 to hit plus damage (dice doubled on a natural 20). Plays 3D dice with sound in the app.",
    inputSchema: {
      name: z.string().describe('Attack name as on the sheet, e.g. "Rapier" (fuzzy matched)'),
      mode
    }
  },
  ({ name, mode: m }) => reply(() => call('POST', '/attack', { name, mode: m }))
);

server.registerTool(
  'roll_check',
  {
    title: 'Roll check or save',
    description:
      'Roll a skill check (e.g. "Persuasion"), ability check ("Strength"), saving throw (kind "save") or initiative with the character\'s bonuses. Plays 3D dice in the app.',
    inputSchema: {
      name: z.string().describe('Skill or ability, e.g. "Arcana", "dex"; ignored for initiative'),
      kind: z.enum(['skill', 'ability', 'save', 'initiative']).optional().describe('Defaults to skill, then ability'),
      mode
    }
  },
  ({ name, kind, mode: m }) => reply(() => call('POST', '/check', { name, kind, mode: m }))
);

server.registerTool(
  'roll_dice',
  {
    title: 'Roll dice',
    description: 'Roll any dice notation, e.g. "2d6+3", "d20", "1d8+1d6". Supports d4 d6 d8 d10 d12 d20 d100. Plays 3D dice in the app.',
    inputSchema: {
      notation: z.string().describe('Dice notation, e.g. "3d6+2"'),
      label: z.string().optional().describe('What the roll is for, shown in the app')
    }
  },
  ({ notation, label }) => reply(() => call('POST', '/roll', { notation, label }))
);

server.registerTool(
  'apply_damage',
  {
    title: 'Apply damage',
    description: "Reduce the character's current HP (not below 0), with hit effects and sound in the app.",
    inputSchema: {
      amount: z.number().int().min(0).describe('Damage taken'),
      type: z.string().optional().describe('Damage type, e.g. "slashing"')
    }
  },
  ({ amount, type }) => reply(() => call('POST', '/damage', { amount, type }))
);

server.registerTool(
  'heal',
  {
    title: 'Heal',
    description: "Restore the character's current HP (up to max), with a heal effect in the app.",
    inputSchema: { amount: z.number().int().min(0).describe('Hit points regained') }
  },
  ({ amount }) => reply(() => call('POST', '/heal', { amount }))
);

await server.connect(new StdioServerTransport());
