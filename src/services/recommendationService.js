// Recommendation service — tiered graceful degradation.
//
// The UI calls getSuggestions(cart) and gets back { tier, source, items, reason } no matter
// what. The "smart" layer never crashes the page; it just becomes less smart if a higher tier
// is unavailable:
//
//   Tier 1  ai      -> Local LLM via Ollama (http://localhost:11434). Context-aware, natural.
//   Tier 2  rules   -> Offline market-basket / co-occurrence engine. Real recommender, instant.
//   Tier 3  popular -> Static popular staples. Always works, even for an empty/unknown cart.
//
// This mirrors how production ML features degrade: when the model service is down you fall back
// to cached rules, then to a safe default — the customer always gets a useful experience.

import { PRODUCT_BY_ID, ASSOCIATIONS, RECIPES, POPULAR } from '../data/catalog.js';
import { learnedAdjacency } from './learnedAssociations.js';

// All three are overridable via Vite env vars (see .env.example) without touching code.
//   gemma4:e4b  -> Gemma 4 edge model (~4B effective), newest + best quality here
//   gemma:latest-> lighter fallback if e4b feels slow on this machine
const OLLAMA_URL = import.meta.env?.VITE_OLLAMA_URL || 'http://localhost:11434/api/generate';
const OLLAMA_MODEL = import.meta.env?.VITE_OLLAMA_MODEL || 'gemma4:e4b';
const OLLAMA_TIMEOUT_MS = Number(import.meta.env?.VITE_OLLAMA_TIMEOUT_MS) || 8000;

let _model = OLLAMA_MODEL;
export function setModel(m) { _model = m; }

function toIdList(cart) {
  return Object.keys(cart).filter((id) => PRODUCT_BY_ID[id]);
}

function hydrate(ids) {
  return ids.map((id) => PRODUCT_BY_ID[id]).filter(Boolean);
}

// --- Tier 3: static popular --------------------------------------------------
function popularSuggestions(cartIds, limit) {
  const items = hydrate(POPULAR.filter((id) => !cartIds.includes(id))).slice(0, limit);
  return { tier: 3, source: 'popular', items, reason: 'Popular staples other shoppers love' };
}

// --- Tier 2: rules-based market-basket --------------------------------------
// Scores candidates by how many cart items "point to" them, combining two signals:
//   1. the hardcoded ASSOCIATIONS graph (curated defaults), and
//   2. learned co-occurrences from this device's past checkouts (adapts to the user).
// Also looks for a near-complete recipe to give a human-readable reason.
function rulesSuggestions(cartIds, limit, learned = learnedAdjacency()) {
  if (cartIds.length === 0) return popularSuggestions(cartIds, limit);

  const score = {};
  let learnedDrove = false;

  for (const id of cartIds) {
    // Curated graph: +1 per pointing item.
    for (const rec of ASSOCIATIONS[id] || []) {
      if (cartIds.includes(rec)) continue;
      score[rec] = (score[rec] || 0) + 1;
    }
    // Learned graph: weight by how often the pair was actually bought together, capped so a
    // single heavy pairing can't completely dominate the curated signal.
    for (const [rec, count] of Object.entries(learned[id] || {})) {
      if (cartIds.includes(rec)) continue;
      const boost = Math.min(count, 3); // cap influence of any one learned pair
      if (boost > 0) {
        score[rec] = (score[rec] || 0) + boost;
        learnedDrove = true;
      }
    }
  }

  // Recipe completion: if the cart has 2 of 3 recipe items, suggest the missing one with a reason.
  let reason = 'Frequently bought together';
  for (const recipe of RECIPES) {
    const have = recipe.needs.filter((n) => cartIds.includes(n));
    const missing = recipe.needs.filter((n) => !cartIds.includes(n));
    if (have.length >= 2 && missing.length >= 1) {
      reason = `You’re one item from a ${recipe.name}`;
      for (const m of missing) score[m] = (score[m] || 0) + 3; // boost recipe completions
    }
  }

  const ranked = Object.entries(score)
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id)
    .slice(0, limit);

  if (ranked.length === 0) return popularSuggestions(cartIds, limit);
  // If learning influenced the picks and no recipe reason took precedence, say so — it makes
  // the "it adapts to you" behavior visible rather than hidden.
  if (learnedDrove && reason === 'Frequently bought together') {
    reason = 'Learned from your past baskets';
  }
  return { tier: 2, source: 'rules', items: hydrate(ranked), reason };
}

// Tolerant JSON parse for small-model output: tries strict parse first, then strips
// markdown code fences, then extracts the first {...} block. Throws if nothing parses.
function parseLooseJson(raw) {
  if (raw == null) throw new Error('Empty LLM response');
  const text = String(raw).trim();
  try { return JSON.parse(text); } catch { /* fall through */ }
  const unfenced = text.replace(/```(?:json)?/gi, '').trim();
  try { return JSON.parse(unfenced); } catch { /* fall through */ }
  const match = unfenced.match(/\{[\s\S]*\}/);
  if (match) return JSON.parse(match[0]);
  throw new Error('Could not parse JSON from LLM response');
}

// --- Tier 1: local LLM via Ollama -------------------------------------------
function buildPrompt(cartIds) {
  const cartNames = hydrate(cartIds).map((p) => `${p.name} (${p.id})`).join(', ');
  const menu = Object.values(PRODUCT_BY_ID).map((p) => p.id).join(', ');
  return `You are a helpful grocery shopping assistant for an Indian grocery store.
The customer's cart contains: ${cartNames || '(empty)'}.
Available product ids you may recommend from: ${menu}.
Suggest up to 3 complementary products the customer is likely to want, that are NOT already in the cart.
Respond with ONLY valid JSON, no markdown, in this exact shape:
{"reason":"<short friendly reason, max 8 words>","ids":["id1","id2","id3"]}`;
}

async function llmSuggestions(cartIds, limit) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), OLLAMA_TIMEOUT_MS);
  try {
    const resp = await fetch(OLLAMA_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        model: _model,
        prompt: buildPrompt(cartIds),
        stream: false,
        format: 'json',
        options: { temperature: 0.4 },
      }),
    });
    clearTimeout(timer);
    if (!resp.ok) throw new Error(`Ollama HTTP ${resp.status}`);

    const data = await resp.json();
    // Ollama returns { response: "<string>" }; with format:json it's usually clean JSON,
    // but small/edge models occasionally wrap it in ``` fences or add stray text. Be tolerant.
    const parsed = parseLooseJson(data.response);
    const ids = (parsed.ids || [])
      .filter((id) => PRODUCT_BY_ID[id] && !cartIds.includes(id))
      .slice(0, limit);

    if (ids.length === 0) throw new Error('LLM returned no usable ids');
    return {
      tier: 1,
      source: 'ai',
      items: hydrate(ids),
      reason: parsed.reason || 'Picked for your cart by AI',
    };
  } catch (err) {
    clearTimeout(timer);
    // Any failure (Ollama not running, timeout, bad JSON, CORS) cascades down a tier.
    throw err;
  }
}

/**
 * Public API. Always resolves — never rejects — so the UI can rely on getting suggestions.
 * Returns { tier, source, items, reason }.
 *
 * Caches by the sorted set of cart ids: an unchanged basket never re-hits the LLM, which
 * avoids redundant (and on e4b, multi-second) calls and keeps the UI snappy.
 */
const _cache = new Map();
const cacheKey = (cartIds, limit) => `${limit}:${[...cartIds].sort().join(',')}`;

export async function getSuggestions(cart, { limit = 3 } = {}) {
  const cartIds = toIdList(cart);
  const key = cacheKey(cartIds, limit);
  if (_cache.has(key)) return _cache.get(key);

  let result;
  try {
    result = await llmSuggestions(cartIds, limit);
  } catch {
    // Fall through to the offline engine.
    try {
      result = rulesSuggestions(cartIds, limit);
    } catch {
      result = popularSuggestions(cartIds, limit);
    }
  }
  // Only cache confident results: LLM (1) and rules (2). Tier-3 popular is a last-resort
  // default we'd happily retry, so we don't pin it.
  if (result.tier !== 3) _cache.set(key, result);
  return result;
}

/** Invalidate the suggestion cache — call after a checkout so newly learned associations
 *  are reflected the next time the same basket is seen. */
export function clearSuggestionCache() {
  _cache.clear();
}

/**
 * Fire-and-forget warmup: triggers Ollama to load the model into memory on app start so the
 * user's first real suggestion is fast instead of paying the cold-start cost. Safe to call
 * anytime — failures are swallowed (Ollama may not be running, which is fine).
 */
export function warmupLLM() {
  llmSuggestions([], 1).catch(() => {});
}

// Exported for unit tests (so the deterministic tiers can be tested without a network).
export const __test__ = { rulesSuggestions, popularSuggestions, buildPrompt, parseLooseJson };
