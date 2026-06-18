# FreshCart — Smart Grocery Cart & Discount System

A small but deliberately *deep* shopping-cart app for an Indian grocery store, built as an
interview case study. It covers the four required capabilities — **add items, calculate total,
apply discount, display final amount** — and then goes a level deeper in ways that matter for a
grocery retailer:

- A **tiered, on-device AI recommendation engine** that suggests complementary products as you
  shop, and **degrades gracefully** (local LLM → offline rules → popular) so the feature *never breaks*.
- An **offline recommender that learns from your past baskets** — real market-basket learning,
  on-device, no backend.
- A **stacked discount engine** (coupons + automatic spend tiers + category BOGO) with an itemized
  breakdown of *why* the price dropped, a **threshold nudge** ("add ₹50 more for 8% off"), and a
  **one-tap best-coupon suggestion**.
- Quality-of-life polish: **cart persistence** across reloads, **async race-condition safety**, and
  **suggestion caching + model warmup** for snappy, low-cost AI calls.

---

## Screenshots

A populated cart, with the offline recommender completing a recipe, a spend-threshold nudge, and a
one-tap coupon suggestion:

![FreshCart main screen](docs/02_hero_offline.png)

The recommendation badge makes the active tier visible. Left: the live local LLM (Gemma on Ollama).
Right: the offline tier adapting to past purchases.

![AI tier](docs/05_ai_tier.png)
![Learned recommendations](docs/06_learned.png)

---

## Quick start

```bash
# Requires Node 18+ (tested on Node 24). Check with: node -v
npm install        # installs dependencies
npm run dev        # builds and serves the app locally at http://127.0.0.1:5173
```

Other commands:

```bash
npm test           # run the unit test suite (35 tests: cart, discount, recommender, learning)
npm run build      # production build into dist/
npm run preview     # serve the production build locally
```

> The app is **fully functional with zero extra setup** — you do **not** need an AI model installed.
> Without a local LLM, recommendations are served by the built-in offline engine, which itself
> learns from your checkouts. The live LLM is an optional enhancement (below).

### Platform notes

- Install dependencies on the machine and OS you are actually using. `node_modules` is not portable
  between macOS, Windows, and Linux because packages like `vite`, `esbuild`, and `rollup` ship
  platform-specific binaries.
- If this project arrives as a zip from another machine, delete any copied `node_modules` folder
  and run `npm install` again locally.
- Keep `package-lock.json` committed so the dependency graph stays reproducible across operating
  systems.
- This repo is tested on Windows and should also install cleanly on macOS as long as dependencies
  are reinstalled after extraction.

---

## Optional: enable the live local LLM (Tier 1)

Recommendations get smarter if a local model is running via [Ollama](https://ollama.com).
This is optional — the app detects availability automatically and falls back if it's absent.

```bash
# 1. Install Ollama (https://ollama.com/download), then pull a small/edge model
ollama pull gemma4:e4b       # Gemma 4 edge (~4B), newest + best quality here
# or, for a lighter/faster option:
# ollama pull gemma:latest

# 2. Allow the browser (the Vite dev origin) to call Ollama, then serve it.
#    OLLAMA_ORIGINS is REQUIRED — without it the browser request is blocked by CORS
#    and the app silently stays on the offline tier.
OLLAMA_ORIGINS=http://localhost:5173 ollama serve
```

Reload the app. The suggestions badge switches to **"AI suggestions · Local LLM"** once connected.
The first suggestion after a cold start can take a few seconds while the model loads into memory;
the app fires a warmup call on launch to minimise this, and subsequent calls are fast.

**Configuring the model (optional).** Copy `.env.example` to `.env` and edit any of:

```bash
VITE_OLLAMA_MODEL=gemma4:e4b                       # model tag
VITE_OLLAMA_URL=http://localhost:11434/api/generate # endpoint
VITE_OLLAMA_TIMEOUT_MS=8000                          # fall back to offline after this
```

> **Model choice.** This task — pick 3 complementary grocery items as JSON — is light, so an
> edge-class model is the right call. `gemma4:e4b` gives the best pairings and reliable JSON;
> `gemma:latest` is a lighter, faster fallback. Larger models (12B/27B+) only add latency that
> risks tripping the timeout and falling back to the offline tier.

> **Why local instead of a cloud API?** Lower cost (no per-call fees), privacy (the cart never
> leaves the machine), and it demonstrates an on-prem / edge deployment pattern suited to
> enterprise retail.

---

## Smart features in detail

### How it works

The diagram below follows what happens as a shopper uses the app: items are added, the cart is
priced, suggestions are fetched from the best available tier, and checkout records the basket so
future offline suggestions learn from it.

![System flow](docs/diag_workflow.png)

### Tiered recommendations with graceful degradation

The UI calls a single function, `getSuggestions(cart)`, and always gets a usable result. Behind it
are three tiers; if one is unavailable, the next takes over automatically:

| Tier | Source | When it runs | Experience |
|------|--------|--------------|------------|
| 1 | **Local LLM (Gemma / Ollama)** | Model reachable on `localhost:11434` | Natural, context-aware picks |
| 2 | **Rules engine (market-basket)** | LLM down / timeout / bad response | Instant offline "frequently bought together" + recipe completion + **learned pairs** |
| 3 | **Popular staples** | Cart empty or no rule matches | Safe default, never blank |

A badge in the UI shows which tier is currently answering, so the degradation is *visible*, not
hidden. This mirrors how production ML features fall back to cached/rules-based logic when a model
service is unavailable.

### On-device learning (the offline tier adapts to you)

When you **check out**, the app records every co-occurring item pair from that basket into
`localStorage`. The Tier-2 recommender blends these learned co-occurrences with the curated
association graph, so after a few checkouts the offline "Smart picks" reflect *your* buying
patterns — and the badge reason changes to **"Learned from your past baskets."** A single heavy
pairing is capped so it can't dominate the curated signal. This is classic market-basket learning,
done entirely on-device with no backend or accounts.

To reset learned data during a demo: `localStorage.removeItem('freshcart:assoc:v1')` in dev tools.

### Stacked discount engine

Three discount sources stack in a deliberate, documented order (see `src/logic/discount.js`):

1. **Category BOGO** — every 2nd unit of a configured category (bakery) is free.
2. **Coupon code** — validated, case-insensitive, with minimum-spend gating.
   Built-in codes: `FRESH10` (10% off), `SAVE50` (₹50 off over ₹300), `WELCOME15` (15% off over ₹500).
3. **Automatic spend tier** — 5% off over ₹500, 8% off over ₹1,000 (best qualifying tier applies).

Every applied discount returns a labeled line so the cart itemizes the savings. Totals are
floor-clamped at ₹0 and all currency math is centralized to avoid floating-point drift.

### Threshold nudge + auto-coupon

- **Threshold nudge:** a progress bar showing how close the basket is to the next auto-discount
  tier ("Add ₹380 more for 5% off"), measured against the same base the tier actually applies to.
- **Best-coupon suggestion:** a one-tap chip that applies the single highest-saving eligible coupon
  for the current cart, updating live as the basket changes.

### Reliability & performance touches

- **Cart persistence:** cart + applied coupon survive a page reload (localStorage), with defensive
  validation that drops corrupt data and unknown product ids.
- **Async race guard:** suggestion fetches are debounced and tagged with a request id, so a slow
  older response can never overwrite a newer one.
- **Suggestion cache + warmup:** identical baskets are served from an in-memory cache (no redundant
  LLM calls); a warmup ping on launch loads the model early. The cache is invalidated on checkout so
  newly learned associations show immediately.

---

## Tech stack

- **React 18** + **Vite 5** — fast dev server and build.
- **Tailwind CSS** — styling, custom "leaf" palette and design tokens.
- **lucide-react** — icons.
- **Vitest** — unit tests for the pure logic and service modules.
- **Ollama** (optional) — local LLM runtime for Tier-1 recommendations.

No backend, no database, no cloud API keys.

## Project structure

```
src/
  data/catalog.js                 Products, curated association graph, recipes, popular staples
  logic/
    money.js                      Rounding + INR formatting (single source of currency truth)
    cart.js                       Pure, immutable cart operations + validation
    discount.js                   Stacked discount engine, threshold nudge, best-coupon picker
  services/
    recommendationService.js      Tiered getSuggestions(): LLM -> rules -> popular, + cache/warmup
    learnedAssociations.js        On-device market-basket learning (record/blend/clear)
  hooks/useCart.js                State, derived pricing, persistence, debounced + race-safe
                                  suggestions, checkout (records learning)
  components/                     ProductGrid, Suggestions, Cart (presentational)
  test/logic.test.js              35 unit tests
```

Design principle throughout: **all business logic is pure and UI-free**, so it is independently
testable and the React layer stays thin. Services are written with **injectable dependencies**
(e.g. the learning store) so they can be tested without a browser or network.

---

## Assumptions made

- **Currency & locale:** prices are in INR, formatted with `en-IN`; values are illustrative.
- **No backend:** the catalog and the curated recommendation rules are bundled client-side, which
  is enough for the assessment and keeps the demo zero-setup. In production these would come from APIs.
- **Persistence is local & anonymous:** cart, applied coupon, and learned associations live in the
  browser's `localStorage` (no login, no server). This is per-device by design.
- **Quantities** are whole numbers, 1–99 per line; invalid input is rejected with a friendly message.
- **Discount stacking order** is fixed and documented; the "best" spend tier wins (tiers don't combine).
- **The LLM is best-effort:** an ~8s timeout protects UX; any failure silently falls to the offline tier.
- **GST/tax** is out of scope for this exercise and not added to the total.

---

## Validation & error handling highlights

- Cart operations reject unknown products and non-positive / non-integer quantities.
- Coupon validation returns user-facing reasons (unknown code, minimum spend not met) — never throws.
- The recommendation service never rejects: failures cascade through tiers instead of surfacing errors.
- The tolerant JSON parser handles edge-model quirks (markdown fences, stray prose around the JSON).
- Persistence loaders defensively ignore corrupt/old data and drop ids not in the current catalog.
- Totals can never go negative; flat coupons can't exceed the running subtotal.
- Keyboard focus states, `aria-label`s on icon buttons, an accessible progress bar, and
  reduced-motion support are included.

---

## Future enhancements

Deliberately scoped out of this assessment to keep it focused and demo-safe, but here's how I'd
extend it with more time:

- **Photo / handwritten-list import (OCR):** populate the cart from a typed or photographed shopping
  list. Would use a vision model or OCR library with fuzzy matching against the catalog; left out
  here because handwriting recognition is unreliable enough to risk a live demo.
- **Live inventory & stock alerts:** real-time availability and "only 3 left" nudges. Needs a real
  inventory service (e.g. a WebSocket feed); faking it with random numbers would be misleading, so
  it's noted rather than mocked.
- **Weight-based dynamic pricing:** items sold by weight (₹/kg with a weight selector) rather than
  fixed units. Touches the data model, cart logic, and UI; a meaningful but separate piece of work.
- **Server-side, multi-user recommendations:** move association-rule mining to a backend that learns
  across many shoppers' transactions (support/confidence thresholds), instead of the current
  on-device per-user learning. This is the production version of the learning feature shipped here.
- **Reorder / "buy it again":** one-tap re-add of a previous order, building on the checkout history
  the learning feature already records.
- **Dedicated cart/checkout pages:** a multi-step checkout flow with routing, for a larger app. The
  current single-screen layout is intentionally chosen so everything is visible at once in a demo.
