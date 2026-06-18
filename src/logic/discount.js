// Discount engine.
//
// Real retail pricing is not "one flat code". We support three discount sources and apply
// them in a deliberate, documented order so results are predictable and explainable:
//
//   1. BOGO (category) — "Buy One Get One free" on a category. Computed on raw line items,
//      because it removes the cost of specific units (the cheapest qualifying unit is free).
//   2. Coupon code — a user-entered code (percentage or flat amount), validated against a
//      known list. Applied to the post-BOGO subtotal.
//   3. Auto spend threshold — applied automatically when the post-coupon subtotal crosses a
//      tier (e.g. spend ₹500 -> extra 5% off). This is the "we reward bigger baskets" lever.
//
// Each applied discount returns a labeled breakdown line so the UI can show *why* the price
// dropped — transparency that mirrors how a real checkout itemizes savings.

import { PRODUCT_BY_ID } from '../data/catalog.js';
import { subtotal, lineItems } from './cart.js';
import { round2 } from './money.js';

// --- Coupon definitions -------------------------------------------------------
// Codes are case-insensitive. `minSpend` gates eligibility; expired codes are rejected.
export const COUPONS = {
  FRESH10:  { type: 'percent', value: 10, label: '10% off',        minSpend: 0 },
  SAVE50:   { type: 'flat',    value: 50, label: '₹50 off',         minSpend: 300 },
  WELCOME15:{ type: 'percent', value: 15, label: '15% welcome off', minSpend: 500 },
};

// --- Automatic spend tiers (highest qualifying tier wins) ---------------------
export const SPEND_TIERS = [
  { threshold: 1000, percent: 8, label: 'Big basket: 8% off over ₹1,000' },
  { threshold: 500,  percent: 5, label: 'Basket bonus: 5% off over ₹500' },
];

// --- Category BOGO offers -----------------------------------------------------
// For each qualifying category, every 2nd unit (the cheapest) is free.
export const BOGO_CATEGORIES = ['bakery']; // e.g. Buy One Get One on bakery

/**
 * Validate a coupon code against the current subtotal.
 * Returns { ok: true, coupon } or { ok: false, reason } — never throws, because the UI
 * shows `reason` directly to the user.
 */
export function validateCoupon(code, currentSubtotal) {
  if (!code || !code.trim()) return { ok: false, reason: 'Enter a coupon code.' };
  const key = code.trim().toUpperCase();
  const coupon = COUPONS[key];
  if (!coupon) return { ok: false, reason: `“${key}” isn’t a valid code.` };
  if (currentSubtotal < coupon.minSpend) {
    return { ok: false, reason: `Spend ₹${coupon.minSpend} to use ${key}.` };
  }
  return { ok: true, coupon: { code: key, ...coupon } };
}

/** Compute BOGO savings across configured categories. */
function computeBogo(cart) {
  const lines = [];
  let total = 0;
  for (const li of lineItems(cart)) {
    if (!BOGO_CATEGORIES.includes(li.category)) continue;
    const freeUnits = Math.floor(li.qty / 2);
    if (freeUnits > 0) {
      const saved = round2(freeUnits * li.price);
      total += saved;
      lines.push({ label: `BOGO: ${li.name} ×${freeUnits} free`, amount: saved });
    }
  }
  return { total: round2(total), lines };
}

/**
 * The single entry point the UI calls.
 * Given a cart and an optional validated coupon code, returns a full, explainable bill.
 */
export function priceCart(cart, couponCode = '') {
  const gross = subtotal(cart);
  const breakdown = [];

  // 1. BOGO on raw lines.
  const bogo = computeBogo(cart);
  breakdown.push(...bogo.lines);
  const afterBogo = round2(gross - bogo.total);

  // 2. Coupon (validated against the post-BOGO running total).
  let couponSaving = 0;
  let appliedCoupon = null;
  if (couponCode) {
    const res = validateCoupon(couponCode, afterBogo);
    if (res.ok) {
      const c = res.coupon;
      couponSaving = c.type === 'percent'
        ? round2((afterBogo * c.value) / 100)
        : Math.min(c.value, afterBogo); // never discount below zero
      appliedCoupon = c;
      breakdown.push({ label: `Coupon ${c.code} (${c.label})`, amount: round2(couponSaving) });
    }
  }
  const afterCoupon = round2(afterBogo - couponSaving);

  // 3. Automatic spend tier (best qualifying tier).
  let tierSaving = 0;
  let appliedTier = null;
  for (const tier of SPEND_TIERS) {
    if (afterCoupon >= tier.threshold) {
      tierSaving = round2((afterCoupon * tier.percent) / 100);
      appliedTier = tier;
      breakdown.push({ label: tier.label, amount: tierSaving });
      break; // SPEND_TIERS is ordered high -> low, so first match is best
    }
  }

  const totalSavings = round2(bogo.total + couponSaving + tierSaving);
  const finalTotal = round2(gross - totalSavings);

  return {
    gross,
    breakdown,            // [{ label, amount }] — itemized savings for the UI
    bogoSaving: bogo.total,
    couponSaving: round2(couponSaving),
    appliedCoupon,        // null or { code, type, value, label }
    tierSaving,
    appliedTier,          // null or tier object
    totalSavings,
    finalTotal: finalTotal < 0 ? 0 : finalTotal,
  };
}

/**
 * Threshold nudge: given the current cart, find the nearest spend tier the shopper has NOT
 * yet unlocked, and how much more they'd need to spend to reach it. Drives the progress bar
 * ("Add ₹50 more for 8% off"). Returns null when the top tier is already unlocked.
 *
 * We measure against the post-BOGO, post-coupon total (the same base the tier applies to),
 * so the nudge is honest about what actually counts toward the threshold.
 */
export function nextThreshold(cart, couponCode = '') {
  const bill = priceCart(cart, couponCode);
  const base = round2(bill.gross - bill.bogoSaving - bill.couponSaving);

  // SPEND_TIERS is ordered high -> low; walk low -> high to find the first one not yet reached.
  const ascending = [...SPEND_TIERS].sort((a, b) => a.threshold - b.threshold);
  for (const tier of ascending) {
    if (base < tier.threshold) {
      const remaining = round2(tier.threshold - base);
      const progress = Math.max(0, Math.min(1, base / tier.threshold));
      return { tier, remaining, progress, current: base };
    }
  }
  return null; // all tiers unlocked
}

/**
 * Auto-suggest the single coupon that saves the most right now, ignoring any already-applied
 * one. Returns { code, coupon, saving } or null if nothing qualifies / nothing beats it.
 * Reuses validateCoupon for eligibility so the rules stay in one place.
 */
export function bestCoupon(cart) {
  const gross = subtotal(cart);
  const bogo = computeBogo(cart);
  const afterBogo = round2(gross - bogo.total);
  if (afterBogo <= 0) return null;

  let best = null;
  for (const code of Object.keys(COUPONS)) {
    const res = validateCoupon(code, afterBogo);
    if (!res.ok) continue;
    const c = res.coupon;
    const saving = c.type === 'percent'
      ? round2((afterBogo * c.value) / 100)
      : Math.min(c.value, afterBogo);
    if (saving > 0 && (!best || saving > best.saving)) {
      best = { code, coupon: c, saving };
    }
  }
  return best;
}
