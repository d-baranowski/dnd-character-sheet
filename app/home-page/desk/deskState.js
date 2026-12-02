// Which sheet pages are open on the desk (several can be open side by side).
// Remembered between sessions; at least one page is always open.

const KEY = 'dnd-open-pages';
export const PAGE_ORDER = ['/', '/equipment', '/background'];

const load = () => {
  try {
    const pages = JSON.parse(localStorage.getItem(KEY));
    if (Array.isArray(pages) && pages.length) return pages;
  } catch (e) {
    // fall through
  }
  return ['/'];
};

let openPages = load();
const listeners = new Set();
let lastOpened = null;

// Stats, inventory, depiction, then spell pages in the order they were opened.
const ordered = pages =>
  [...pages].sort((a, b) => {
    const ia = PAGE_ORDER.indexOf(a);
    const ib = PAGE_ORDER.indexOf(b);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });

const save = () => {
  localStorage.setItem(KEY, JSON.stringify(openPages));
  listeners.forEach(fn => fn(openPages, lastOpened));
};

export const getOpenPages = () => openPages;
export const getLastOpened = () => lastOpened;
export const isOpen = path => openPages.indexOf(path) !== -1;

export const togglePage = path => {
  if (isOpen(path)) {
    if (openPages.length === 1) return false; // keep one page open
    openPages = openPages.filter(p => p !== path);
    lastOpened = null;
  } else {
    openPages = ordered([...openPages, path]);
    lastOpened = path;
  }
  save();
  return true;
};

/** Drop pages that no longer exist (e.g. a spellcasting class removed). */
export const keepOnly = valid => {
  const next = openPages.filter(p => valid.indexOf(p) !== -1);
  if (next.length !== openPages.length) {
    openPages = next.length ? next : ['/'];
    save();
  }
};

export const onPagesChanged = fn => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
