// Sato's Harvest: where a farm is kept in the browser (2026-12-22). One slot of the browser's storage for each farm, and
// beside it the copy kept from the morning (the slot's name + MORNING). The game used to be saved only each morning, with
// no second copy: a save that could not be read was a farm lost. Nothing here touches the page: `storage` is localStorage
// (or a stand-in, in tests/farm-sim.mjs), `load` is sim.loadState. A browser may refuse storage altogether, or have no
// room left; every function here answers that with "nothing" or false, never with an error.
export const MORNING = '-morning';

const get = (storage, key) => { try { return storage ? storage.getItem(key) : null; } catch { return null; } };
const read = (storage, key, load) => { const text = get(storage, key); if (!text) return null; try { return load(text) || null; } catch { return null; } };

// Stores the text; false if the browser would not take it.
export function write(storage, key, text) { try { if (!storage) return false; storage.setItem(key, text); return true; } catch { return false; } }

// What a slot holds: the farm (state), where it was read from ('save', or 'morning' when the farm itself was missing or
// unreadable and the morning's copy was not), and whether something is stored there that could not be read.
export function readSlot(storage, key, load) {
  const text = get(storage, key), state = read(storage, key, load);
  if (state) return { state, from: 'save', unreadable: false };
  const copy = read(storage, key + MORNING, load);
  if (copy) return { state: copy, from: 'morning', unreadable: !!text };
  return { state: null, from: null, unreadable: !!text || !!get(storage, key + MORNING) };
}

// After the morning's save: the farm as it stands in the slot is copied beside it.
export function keepMorning(storage, key) { const text = get(storage, key); return !!text && write(storage, key + MORNING, text); }

// The morning's copy, if it is there and can be read.
export const morningOf = (storage, key, load) => read(storage, key + MORNING, load);

// "Start today again": the morning's copy goes back in the slot. Only a copy that can be read is ever put there.
export function backToMorning(storage, key, load) { return !!morningOf(storage, key, load) && write(storage, key, get(storage, key + MORNING)); }
