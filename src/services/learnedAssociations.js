// Learned associations — lightweight on-device market-basket learning.
//
// When a basket is checked out, we record every unordered pair of items in it as a
// co-occurrence. Over several checkouts these counts build a personal "bought together"
// graph that the Tier-2 recommender blends with the hardcoded ASSOCIATIONS. No backend,
// no accounts — it all lives in localStorage on this device.
//
// Storage shape: { "id1|id2": count, ... }  (pair key is the two ids sorted, joined by '|')

const STORAGE_KEY = 'freshcart:assoc:v1';

// The store is injectable so unit tests can run without a real localStorage.
function defaultStore() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function pairKey(a, b) {
  return [a, b].sort().join('|');
}

/** Read the raw learned-pair counts. Returns {} on any error or if empty. */
export function loadLearned(store = defaultStore()) {
  if (!store) return {};
  try {
    const raw = store.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

/**
 * Record co-occurrences for one checked-out basket. Every unordered pair of distinct ids in
 * the basket gets its count incremented. Returns the updated counts.
 */
export function recordBasket(cartIds, store = defaultStore()) {
  const ids = [...new Set(cartIds)].filter(Boolean);
  if (ids.length < 2) return loadLearned(store); // a single item teaches us no pairing

  const counts = loadLearned(store);
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const key = pairKey(ids[i], ids[j]);
      counts[key] = (counts[key] || 0) + 1;
    }
  }
  if (store) {
    try { store.setItem(STORAGE_KEY, JSON.stringify(counts)); } catch { /* non-fatal */ }
  }
  return counts;
}

/**
 * Build an adjacency map { id: { otherId: count } } from the flat pair counts, so the
 * recommender can look up "what has this item been bought with, and how often".
 */
export function learnedAdjacency(store = defaultStore()) {
  const counts = loadLearned(store);
  const adj = {};
  for (const [key, count] of Object.entries(counts)) {
    const [a, b] = key.split('|');
    (adj[a] ||= {})[b] = count;
    (adj[b] ||= {})[a] = count;
  }
  return adj;
}

/** Clear all learned data (handy for demos / resetting). */
export function clearLearned(store = defaultStore()) {
  if (!store) return;
  try { store.removeItem(STORAGE_KEY); } catch { /* non-fatal */ }
}

export const __test__ = { pairKey, STORAGE_KEY };
