# AI Tools — Usage Note

**Tools used:** Claude (Anthropic) as the primary AI pair-programmer for planning, code
generation, and debugging, plus a local **Gemma 4 model running on Ollama** as a *runtime*
component of the app itself (the Tier-1 recommendation engine).

**How they helped.** I used Claude to move fast without sacrificing structure. It helped me shape
the architecture early — separating pure business logic (cart, discount, money, learning) from the
React UI so the logic could be unit-tested in isolation — and then generate that logic, the
component layer, and a 35-test suite. The most valuable uses were design decisions rather than raw
code: landing on a three-tier graceful-degradation strategy (local LLM → offline market-basket
rules → popular staples) where the UI calls one function and never sees a failure; and extending the
offline tier into an on-device learning system that records co-occurrences at checkout and blends
them into the recommender, so it adapts to the shopper instead of staying static. Claude also helped
me catch real engineering issues — for example, a race condition where a slow LLM response could
overwrite a newer one (fixed with a request-id guard), and a caching bug where freshly learned
associations wouldn't appear until the cache was invalidated on checkout. I used it to verify the
trickier discount math (stacked BOGO + coupon + spend-tier) by running the pure functions directly
against hand-computed expectations before trusting them. I chose a local LLM over a cloud API on
purpose: it keeps the cart on-device (privacy), costs nothing per call, and demonstrates an
edge-deployment pattern that fits enterprise retail.

**Challenges.** The main one was making the AI feature *dependable* — an LLM that may or may not be
running can't be allowed to degrade the core checkout experience, so the recommender fails silently
and cascades tiers with a timeout, and the active tier is shown in the UI so the behavior is
transparent. Small models also occasionally wrap JSON in markdown or prose despite being asked not
to, so I added a tolerant parser rather than a brittle `JSON.parse`. A practical hurdle was
browser-to-Ollama CORS: calling `localhost:11434` from the Vite dev origin needs `OLLAMA_ORIGINS`
set, which is documented in the README so it "just works." Throughout, I treated AI output as a
draft, not a final answer — reviewing every generated module, tightening validation, rounding, and
accessibility, and keeping the LLM prompt constrained (JSON-only, ids restricted to the real
catalog) so responses are safe to act on directly. I also made a point of deciding what *not* to
build (OCR import, faked live inventory) where it would add risk without real value, and documented
those as future work instead.
