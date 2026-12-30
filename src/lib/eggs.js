// The hidden jokes. Finding one shows a note; the footer keeps the score and
// gives a hint for the rest.
export const EGGS = {
  torch: "There is something behind the About text. Hold a light to it.",
  note: "Someone left a note on the back of the computer.",
  command: "The computer obeys one command that help does not list.",
  friday: "On the bench, deploy to production on a Friday.",
  orbit: "Two astronauts near the planet are having a hard talk.",
};
const KEY = "jokes-found";
const listeners = new Set();

const read = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY)).filter((id) => Object.hasOwn(EGGS, id));
  } catch {
    return []; // nothing saved yet, or storage is off
  }
};
let state = { found: read(), last: null };

export const eggs = {
  subscribe: (listener) => (listeners.add(listener), () => listeners.delete(listener)),
  getSnapshot: () => state,
  find(id) {
    if (state.found.includes(id)) return;
    state = { found: [...state.found, id], last: id };
    try {
      localStorage.setItem(KEY, JSON.stringify(state.found));
    } catch { /* the score lasts until the page closes */ }
    listeners.forEach((listener) => listener());
  },
};
