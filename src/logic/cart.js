// Pure cart logic. No React, no DOM — every function takes state and returns new state,
// so it is trivially unit-testable and the UI layer stays thin.
//
// Cart shape:  { [productId]: quantity }   e.g. { tomato: 2, milk: 1 }
// We key by id and store quantity rather than duplicating product objects, which keeps
// state minimal and makes quantity edits O(1).

import { PRODUCT_BY_ID } from '../data/catalog.js';
import { round2 } from './money.js';

export const MAX_QTY = 99;

/** Guard: is this a known product id? */
export function isValidProduct(id) {
  return Object.prototype.hasOwnProperty.call(PRODUCT_BY_ID, id);
}

/**
 * Add `qty` of a product to the cart.
 * Throws on unknown product or non-positive/non-integer quantity — callers (UI) catch
 * and surface a friendly message. Quantities are clamped to MAX_QTY.
 */
export function addItem(cart, id, qty = 1) {
  if (!isValidProduct(id)) throw new Error(`Unknown product: ${id}`);
  if (!Number.isInteger(qty) || qty <= 0) throw new Error('Quantity must be a positive whole number');
  const next = { ...cart };
  next[id] = Math.min((next[id] || 0) + qty, MAX_QTY);
  return next;
}

/** Set an exact quantity. Setting to 0 (or below) removes the line. */
export function setQty(cart, id, qty) {
  if (!isValidProduct(id)) throw new Error(`Unknown product: ${id}`);
  if (!Number.isInteger(qty)) throw new Error('Quantity must be a whole number');
  const next = { ...cart };
  if (qty <= 0) {
    delete next[id];
  } else {
    next[id] = Math.min(qty, MAX_QTY);
  }
  return next;
}

/** Remove a line entirely. */
export function removeItem(cart, id) {
  const next = { ...cart };
  delete next[id];
  return next;
}

/** Total number of physical items (sum of quantities). */
export function itemCount(cart) {
  return Object.values(cart).reduce((sum, q) => sum + q, 0);
}

/** Expand the cart map into detailed line items for display and pricing. */
export function lineItems(cart) {
  return Object.entries(cart)
    .filter(([id]) => isValidProduct(id))
    .map(([id, qty]) => {
      const p = PRODUCT_BY_ID[id];
      return {
        id,
        name: p.name,
        emoji: p.emoji,
        unit: p.unit,
        category: p.category,
        price: p.price,
        qty,
        lineTotal: round2(p.price * qty),
      };
    });
}

/** Subtotal before any discount. */
export function subtotal(cart) {
  return round2(lineItems(cart).reduce((sum, li) => sum + li.lineTotal, 0));
}
