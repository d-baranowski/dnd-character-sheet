// Play mode (default): click a rollable thing on the sheet to roll it, and
// hovering shows what will roll. Edit mode (the pencil): clicks open the
// sheet's editors as before.
//
// Rollable elements carry data-roll="kind:name". Several sit under the
// sheet's click-catching overlays, so hit-test everything under the pointer,
// not just the event target.
//
// Shift = advantage, Alt/Option = disadvantage; otherwise the panel's mode.
import { rollAttack, rollCheck, takeMode } from './control';
import { isEditing, isCopying, copyValue, onEditing } from './editMode';
import { SKILLS, abilityModifier, attacks, hitPoints, initiativeBonus, saveBonus, skillBonus } from './character';
import { formatModifier } from './engine';

// What copy mode puts on the clipboard for a tagged element.
const valueText = tag => {
  const [kind, ...rest] = tag.split(':');
  const name = rest.join(':');
  const s = document.store.getState();
  switch (kind) {
    case 'skill': {
      const entry = SKILLS.find(([n]) => n === name);
      return `${name} ${formatModifier(skillBonus(s, name, entry ? entry[1] : 'Strength'))}`;
    }
    case 'save':
      return `${name} save ${formatModifier(saveBonus(s, name))}`;
    case 'ability':
      return `${name} ${s.attributesReducer[name] || ''} (${formatModifier(abilityModifier(s, name))})`;
    case 'initiative':
      return `Initiative ${formatModifier(initiativeBonus(s))}`;
    case 'attack': {
      const a = attacks(s).find(x => x.name === name);
      if (!a) return name;
      const damage = a.damageDice ? `, ${a.damageDice}${formatModifier(a.damageBonus)} ${a.damageType}`.trimEnd() : '';
      return `${a.name}: ${formatModifier(a.toHit)} to hit${damage}`;
    }
    case 'hitdie': {
      const hp = hitPoints(s);
      return `HP ${hp.current}/${hp.max}`;
    }
    default:
      return '';
  }
};

const findTagged = (x, y) => {
  const stack = document.elementsFromPoint(x, y);
  // Pick the smallest tagged element under the pointer: some groups (the
  // ability boxes) contain HTML blocks that stretch across the whole sheet,
  // so the first tagged ancestor in the stack isn't necessarily the one
  // actually under the pointer.
  let best = null;
  let bestArea = Infinity;
  for (let i = 0; i < stack.length; i += 1) {
    const el = stack[i];
    // Anything in an open dialog, drawer or the dice UI wins over the sheet.
    if (el.closest && el.closest('.ui.modal, .ui.popup, .dnd-panel, .dnd-card, .dnd-dialog, .dnd-mode-toggle, .ui.sidebar.visible')) return null;
    const tagged = el.closest && el.closest('[data-roll]');
    if (tagged) {
      const b = tagged.getBoundingClientRect();
      const inside = x >= b.left && x <= b.right && y >= b.top && y <= b.bottom;
      const area = b.width * b.height;
      if (inside && area < bestArea) {
        best = tagged;
        bestArea = area;
      }
    }
  }
  return best;
};

const describe = tag => {
  const [kind, ...rest] = tag.split(':');
  const name = rest.join(':');
  switch (kind) {
    case 'skill':
      return `Roll ${name}`;
    case 'save':
      return `Roll ${name} save`;
    case 'ability':
      return `Roll ${name} check`;
    case 'initiative':
      return 'Roll initiative';
    case 'attack':
      return `Attack with ${name}`;
    case 'hitdie':
      return 'Hit dice';
    default:
      return 'Roll';
  }
};

const roll = (tag, event) => {
  const [kind, ...rest] = tag.split(':');
  const name = rest.join(':');
  let mode = takeMode();
  if (event.shiftKey) mode = 'advantage';
  if (event.altKey) mode = 'disadvantage';
  try {
    if (kind === 'skill') rollCheck({ name, kind: 'skill', mode });
    else if (kind === 'save') rollCheck({ name, kind: 'save', mode });
    else if (kind === 'ability') rollCheck({ name, kind: 'ability', mode });
    else if (kind === 'initiative') rollCheck({ name: 'initiative', kind: 'initiative', mode });
    else if (kind === 'attack') rollAttack({ name, mode });
    else if (kind === 'hitdie') document.store.dispatch({ type: 'SET_HIT_DICE_MODAL_VISIBILITY', visible: true });
  } catch (e) {
    console.error(e);
  }
};

// --- clicks -------------------------------------------------------------------

const onClick = event => {
  if (isEditing() || event.button !== 0) return;
  const tagged = findTagged(event.clientX, event.clientY);
  if (!tagged) return;
  // Keep the sheet's own handlers (editors, drawers) from seeing this click.
  event.stopPropagation();
  event.preventDefault();
  if (isCopying()) copyValue(valueText(tagged.getAttribute('data-roll')));
  else roll(tagged.getAttribute('data-roll'), event);
};

// The ability boxes switch to inline editing on mousedown-outside logic and
// focus; stop the press too, so a roll doesn't also start an edit.
const onMouseDown = event => {
  if (isEditing() || event.button !== 0) return;
  if (findTagged(event.clientX, event.clientY)) event.stopPropagation();
};

// --- hover --------------------------------------------------------------------

let hovered = null;
let hint = null;
let frame = null;
let lastMove = null;

const ensureHint = () => {
  if (!hint) {
    hint = document.createElement('div');
    hint.className = 'dnd-roll-hint';
    document.body.appendChild(hint);
  }
  return hint;
};

const setHovered = (el, x, y) => {
  if (hovered && hovered !== el) hovered.classList.remove('dnd-rollable-hover');
  hovered = el;
  const tip = ensureHint();
  if (!el) {
    tip.classList.remove('on');
    document.body.classList.remove('dnd-roll-cursor');
    return;
  }
  el.classList.add('dnd-rollable-hover');
  document.body.classList.add('dnd-roll-cursor');
  tip.textContent = isCopying()
    ? `Copy "${valueText(el.getAttribute('data-roll'))}"`
    : describe(el.getAttribute('data-roll'));
  tip.style.left = `${x + 14}px`;
  tip.style.top = `${y + 16}px`;
  tip.classList.add('on');
};

const onMouseMove = event => {
  lastMove = event;
  if (frame) return;
  frame = requestAnimationFrame(() => {
    frame = null;
    if (isEditing()) {
      setHovered(null);
      return;
    }
    setHovered(findTagged(lastMove.clientX, lastMove.clientY), lastMove.clientX, lastMove.clientY);
  });
};

export const installSheetRolls = () => {
  window.addEventListener('click', onClick, true);
  window.addEventListener('mousedown', onMouseDown, true);
  window.addEventListener('mousemove', onMouseMove, true);
  const offEditing = onEditing(() => setHovered(null));
  return () => {
    window.removeEventListener('click', onClick, true);
    window.removeEventListener('mousedown', onMouseDown, true);
    window.removeEventListener('mousemove', onMouseMove, true);
    offEditing();
    setHovered(null);
  };
};
