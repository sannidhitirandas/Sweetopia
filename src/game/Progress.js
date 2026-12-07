// Saved game progress, kept in the browser (localStorage). Everything is wrapped in try/catch
// so a blocked or full storage (private mode, quota) just means progress lasts for this visit.
const STORAGE_KEY = 'sweetopia.progress';
const VERSION = 1;

function sanitize(raw) {
  const data = raw && typeof raw === 'object' ? raw : {};
  const candies = Array.isArray(data.candies)
    ? [...new Set(data.candies.filter((value) => Number.isInteger(value) && value >= 0))]
    : [];
  const checkpoint = Number.isInteger(data.checkpoint) && data.checkpoint >= 0 ? data.checkpoint : 0;
  return { candies, checkpoint };
}

function read() {
  try {
    const text = localStorage.getItem(STORAGE_KEY);
    if (!text) return sanitize(null);
    const parsed = JSON.parse(text);
    return parsed && parsed.v === VERSION ? sanitize(parsed) : sanitize(null);
  } catch {
    return sanitize(null);
  }
}

let state = read();

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ v: VERSION, candies: state.candies, checkpoint: state.checkpoint }));
  } catch { /* progress lasts this visit only */ }
}

// A copy of the saved progress: { candies: number[] (indices of collected candies), checkpoint: number }.
export function getProgress() {
  return { candies: [...state.candies], checkpoint: state.checkpoint };
}

export function saveCandies(indices) {
  state = { ...state, candies: sanitize({ candies: indices }).candies };
  persist();
}

export function saveCheckpoint(index) {
  // Checkpoints are reached in order, so progress only ever moves forward.
  state = { ...state, checkpoint: Math.max(state.checkpoint, Number.isInteger(index) && index >= 0 ? index : 0) };
  persist();
}
