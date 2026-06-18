import { useState, useCallback, useEffect, useRef } from 'react';
import { addItem, setQty, removeItem, lineItems, itemCount, subtotal, isValidProduct } from '../logic/cart.js';
import { priceCart } from '../logic/discount.js';
import { getSuggestions, warmupLLM, clearSuggestionCache } from '../services/recommendationService.js';
import { recordBasket } from '../services/learnedAssociations.js';

const STORAGE_KEY = 'freshcart:v1';

// Load persisted cart + coupon from localStorage, defensively (corrupt/old data is ignored,
// and unknown product ids are dropped so a stale catalog can't poison the cart).
function loadPersisted() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { cart: {}, coupon: '' };
    const parsed = JSON.parse(raw);
    const cart = {};
    for (const [id, qty] of Object.entries(parsed.cart || {})) {
      if (isValidProduct(id) && Number.isInteger(qty) && qty > 0) cart[id] = qty;
    }
    return { cart, coupon: typeof parsed.coupon === 'string' ? parsed.coupon : '' };
  } catch {
    return { cart: {}, coupon: '' };
  }
}

/**
 * Single source of truth for the shopping experience. Keeps the cart map, derives pricing
 * synchronously, and fetches recommendations asynchronously (debounced) whenever the cart
 * changes — without ever letting a failed recommendation affect the cart or pricing.
 */
export function useCart() {
  const persisted = loadPersisted();
  const [cart, setCart] = useState(persisted.cart);
  const [coupon, setCoupon] = useState(persisted.coupon);   // applied coupon code (validated)
  const [couponError, setCouponError] = useState('');       // message for the input
  const [toast, setToast] = useState(null);

  const [suggestions, setSuggestions] = useState({ tier: null, source: null, items: [], reason: '' });
  const [suggLoading, setSuggLoading] = useState(false);

  const showToast = useCallback((msg) => {
    setToast(msg);
    window.clearTimeout(showToast._t);
    showToast._t = window.setTimeout(() => setToast(null), 1800);
  }, []);

  // --- cart mutations (wrapped so validation errors become friendly toasts) ---
  const add = useCallback((id, qty = 1) => {
    setCart((c) => {
      try { return addItem(c, id, qty); }
      catch (e) { showToast(e.message); return c; }
    });
  }, [showToast]);

  const changeQty = useCallback((id, qty) => {
    setCart((c) => {
      try { return setQty(c, id, qty); }
      catch (e) { showToast(e.message); return c; }
    });
  }, [showToast]);

  const remove = useCallback((id) => setCart((c) => removeItem(c, id)), []);
  const clear = useCallback(() => { setCart({}); setCoupon(''); setCouponError(''); }, []);

  // Checkout: record the basket's co-occurrences so the offline recommender learns this user's
  // patterns, invalidate the suggestion cache (so the learning shows immediately), confirm, and
  // empty the cart. This is what makes the "Smart picks" tier adapt over repeat checkouts.
  const checkout = useCallback(() => {
    setCart((c) => {
      const ids = Object.keys(c);
      if (ids.length === 0) return c;
      recordBasket(ids);
      clearSuggestionCache();
      showToast(`Order placed · ${ids.length} item${ids.length > 1 ? 's' : ''}. Thanks!`);
      return {};
    });
    setCoupon('');
    setCouponError('');
  }, [showToast]);

  // --- pricing (synchronous, derived) ---
  const bill = priceCart(cart, coupon);
  const lines = lineItems(cart);
  const count = itemCount(cart);

  // --- persist cart + coupon so a refresh doesn't lose the basket ---
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ cart, coupon }));
    } catch { /* storage full or unavailable — non-fatal */ }
  }, [cart, coupon]);

  // --- warm up the local LLM once on mount so the first suggestion isn't cold-start slow ---
  useEffect(() => { warmupLLM(); }, []);

  // --- debounced suggestion fetch on cart change, with a race guard ---
  // Fast successive edits can fire overlapping async calls; on a slow model an older response
  // may resolve last. The monotonically increasing reqId ensures only the latest call's result
  // is allowed to update state, so suggestions can never show a stale basket.
  const debounceRef = useRef();
  const reqIdRef = useRef(0);
  useEffect(() => {
    window.clearTimeout(debounceRef.current);
    setSuggLoading(true);
    const myReqId = ++reqIdRef.current;
    debounceRef.current = window.setTimeout(async () => {
      const res = await getSuggestions(cart, { limit: 3 });
      if (myReqId !== reqIdRef.current) return; // a newer request superseded this one
      setSuggestions(res);
      setSuggLoading(false);
    }, 350);
    return () => window.clearTimeout(debounceRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(cart)]);

  return {
    cart, lines, count, subtotal: subtotal(cart), bill,
    coupon, setCoupon, couponError, setCouponError,
    add, changeQty, remove, clear, checkout,
    suggestions, suggLoading,
    toast, showToast,
  };
}
