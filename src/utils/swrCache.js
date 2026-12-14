/**
 * Lightweight in-memory Stale-While-Revalidate (SWR) cache for page/view data.
 * Prevents skeleton flashes when navigating back between React Router routes or
 * receiving live refresh events, while still revalidating silently in the background.
 */
const store = new Map();
const MAX_ENTRIES = 120;

export function getSwrCache(key) {
  if (!key) return undefined;
  return store.get(key);
}

export function setSwrCache(key, value) {
  if (!key) return;
  if (store.has(key)) {
    store.delete(key);
  } else if (store.size >= MAX_ENTRIES) {
    const oldestKey = store.keys().next().value;
    if (oldestKey !== undefined) {
      store.delete(oldestKey);
    }
  }
  store.set(key, value);
}

export function clearSwrCache(prefix = "") {
  if (!prefix) {
    store.clear();
    return;
  }
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) {
      store.delete(key);
    }
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("customerAuthChange", () => {
    store.clear();
  });
}
