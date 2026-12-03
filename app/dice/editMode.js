// Three ways to use the sheet:
//  - play (default): clicks roll; the sheet's editors stay shut
//  - edit (pencil):  every editor works, for data entry
//  - copy:           clicks copy a value (e.g. "Persuasion +7") to the clipboard

const KEY = 'dnd-sheet-mode';
const MODES = ['play', 'edit', 'copy'];
let mode = MODES.indexOf(localStorage.getItem(KEY)) !== -1 ? localStorage.getItem(KEY) : 'play';
const listeners = new Set();

export const getSheetMode = () => mode;
export const setSheetMode = next => {
  mode = MODES.indexOf(next) !== -1 ? next : 'play';
  localStorage.setItem(KEY, mode);
  listeners.forEach(fn => fn(mode === 'edit', mode));
};
export const isEditing = () => mode === 'edit';
export const isCopying = () => mode === 'copy';
export const setEditing = value => setSheetMode(value ? 'edit' : 'play');
export const onEditing = fn => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

// Copy a value and announce it ("Copied ...").
let copiedListener = () => {};
export const onCopied = fn => {
  copiedListener = fn;
};
export const copyValue = text => {
  const value = String(text || '').trim();
  if (!value) return;
  // The page has no clipboard API in this Electron; use the main process's.
  // eslint-disable-next-line global-require
  require('@electron/remote').clipboard.writeText(value);
  copiedListener(value);
};

// Actions that open an editor (drawer, dialog or picker). Blocked in mouse
// mode; everything else (HP hearts, death saves, inspiration, long rest,
// reading a feature or spell, navigation) still works.
const EDITOR_ACTIONS = {
  SET_DRAWER_ROUTE: () => true,
  OPEN_DRAWER: () => true,
  ADD_ATTACK: () => true,
  OPEN_ATTACK_MODAL: () => true,
  ADD_ITEM: () => true,
  OPEN_MODAL: () => true,
  EQUIPED_OPEN_MODAL: () => true,
  BACKGROUND_OPEN_MODAL: () => true,
  SPELLS_EDIT_SPELL: () => true,
  SET_ALIGNMENT_MODAL_VISIBILITY: action => action.visible
};

let blockedListener = () => {};
export const onEditBlocked = fn => {
  blockedListener = fn;
};
/** For inline editors: true if editing may start, else shows the hint. */
export const mayEdit = () => {
  if (mode === 'edit') return true;
  blockedListener(null);
  return false;
};

// Play-mode reader for long text fields (personality, languages, ...).
let readerListener = () => {};
export const onOpenReader = fn => {
  readerListener = fn;
};
export const openReader = request => readerListener(request);

/**
 * Wrap the store's dispatch so editors don't open in mouse mode. Must run
 * before connected components mount (they capture dispatch).
 */
export const installEditGuard = store => {
  const dispatch = store.dispatch;
  // eslint-disable-next-line no-param-reassign
  store.dispatch = action => {
    const check = action && EDITOR_ACTIONS[action.type];
    if (mode !== 'edit' && check && check(action) && !action.fromDice) {
      blockedListener(action);
      return action;
    }
    return dispatch(action);
  };
};
