// Mouse mode (play, the default) vs pencil mode (data entry).
// In mouse mode clicks roll and the sheet's editors stay shut; pencil mode
// turns every editor back on.

const KEY = 'dnd-edit-mode';
let editing = localStorage.getItem(KEY) === 'true';
const listeners = new Set();

export const isEditing = () => editing;
export const setEditing = value => {
  editing = !!value;
  localStorage.setItem(KEY, String(editing));
  listeners.forEach(fn => fn(editing));
};
export const onEditing = fn => {
  listeners.add(fn);
  return () => listeners.delete(fn);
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
  if (editing) return true;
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
    if (!editing && check && check(action) && !action.fromDice) {
      blockedListener(action);
      return action;
    }
    return dispatch(action);
  };
};
