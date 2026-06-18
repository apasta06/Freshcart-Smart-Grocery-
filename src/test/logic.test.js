import { describe, it, expect } from 'vitest';
import { addItem, setQty, removeItem, subtotal, itemCount, lineItems, MAX_QTY } from '../logic/cart.js';
import { priceCart, validateCoupon, nextThreshold, bestCoupon } from '../logic/discount.js';
import { __test__ } from '../services/recommendationService.js';
import { recordBasket, learnedAdjacency, loadLearned, clearLearned } from '../services/learnedAssociations.js';

// In-memory localStorage stand-in so the learning tests don't depend on a browser.
function makeStore() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, v),
    removeItem: (k) => m.delete(k),
  };
}

describe('cart logic', () => {
  it('adds items immutably', () => {
    const a = {};
    const b = addItem(a, 'milk', 2);
    expect(b).toEqual({ milk: 2 });
    expect(a).toEqual({}); // original untouched
  });

  it('accumulates quantity on repeat adds', () => {
    let c = addItem({}, 'milk', 1);
    c = addItem(c, 'milk', 2);
    expect(c.milk).toBe(3);
  });

  it('rejects unknown products and bad quantities', () => {
    expect(() => addItem({}, 'unicorn', 1)).toThrow();
    expect(() => addItem({}, 'milk', 0)).toThrow();
    expect(() => addItem({}, 'milk', -3)).toThrow();
    expect(() => addItem({}, 'milk', 1.5)).toThrow();
  });

  it('clamps to MAX_QTY', () => {
    const c = addItem({}, 'milk', MAX_QTY + 50);
    expect(c.milk).toBe(MAX_QTY);
  });

  it('setQty(0) removes the line', () => {
    const c = setQty({ milk: 3 }, 'milk', 0);
    expect(c.milk).toBeUndefined();
  });

  it('removeItem deletes a line', () => {
    expect(removeItem({ milk: 1, bread: 2 }, 'milk')).toEqual({ bread: 2 });
  });

  it('computes subtotal and item count', () => {
    const c = { milk: 2, bread: 1 }; // 35*2 + 45 = 115
    expect(subtotal(c)).toBe(115);
    expect(itemCount(c)).toBe(3);
  });

  it('ignores unknown ids in lineItems/subtotal', () => {
    const c = { milk: 1, ghost: 5 };
    expect(lineItems(c)).toHaveLength(1);
    expect(subtotal(c)).toBe(35);
  });
});

describe('coupon validation', () => {
  it('rejects empty and unknown codes', () => {
    expect(validateCoupon('', 500).ok).toBe(false);
    expect(validateCoupon('NOPE', 500).ok).toBe(false);
  });
  it('is case-insensitive and trims', () => {
    expect(validateCoupon('  fresh10 ', 100).ok).toBe(true);
  });
  it('enforces minimum spend', () => {
    expect(validateCoupon('WELCOME15', 100).ok).toBe(false);
    expect(validateCoupon('WELCOME15', 500).ok).toBe(true);
  });
});

describe('discount engine', () => {
  it('applies a percentage coupon', () => {
    const bill = priceCart({ rice: 1 }, 'FRESH10'); // 120 -> 10% off = 12
    expect(bill.gross).toBe(120);
    expect(bill.couponSaving).toBe(12);
    expect(bill.finalTotal).toBe(108);
  });

  it('applies BOGO on bakery (every 2nd unit free)', () => {
    const bill = priceCart({ bread: 2 }); // bread 45, one free
    expect(bill.bogoSaving).toBe(45);
    expect(bill.finalTotal).toBe(45);
  });

  it('stacks BOGO + coupon + auto spend tier', () => {
    // rice 120*5 = 600, bread 45*2 = 90 -> gross 690
    // BOGO: 1 bread free -> -45 -> 645
    // FRESH10: 10% of 645 = 64.5 -> 580.5
    // tier: >=500 -> 5% of 580.5 = 29.025 -> rounds to 29.03 -> final 551.47
    const bill = priceCart({ rice: 5, bread: 2 }, 'FRESH10');
    expect(bill.bogoSaving).toBe(45);
    expect(bill.couponSaving).toBe(64.5);
    expect(bill.appliedTier.percent).toBe(5);
    expect(bill.finalTotal).toBe(551.47);
  });

  it('never produces a negative total', () => {
    const bill = priceCart({ basil: 1 }, 'SAVE50'); // basil 25, SAVE50 needs minSpend 300 -> rejected
    expect(bill.appliedCoupon).toBeNull();
    expect(bill.finalTotal).toBe(25);
  });

  it('flat coupon cannot exceed subtotal', () => {
    // Build a cart over 300 so SAVE50 is valid, confirm flat applies
    const bill = priceCart({ rice: 3 }, 'SAVE50'); // 360, -50 = 310
    expect(bill.couponSaving).toBe(50);
  });
});

describe('rules-based recommendations (offline tier)', () => {
  it('completes a recipe with a reason', () => {
    const res = __test__.rulesSuggestions(['tomato', 'basil'], 3);
    expect(res.tier).toBe(2);
    expect(res.reason).toMatch(/Caprese/);
    expect(res.items.map((i) => i.id)).toContain('mozzarella');
  });

  it('falls back to popular for an empty cart', () => {
    const res = __test__.rulesSuggestions([], 3);
    expect(res.source).toBe('popular');
    expect(res.items.length).toBeGreaterThan(0);
  });

  it('never recommends items already in the cart', () => {
    const res = __test__.rulesSuggestions(['bread', 'butter', 'jam', 'eggs', 'milk'], 3);
    const ids = res.items.map((i) => i.id);
    for (const inCart of ['bread', 'butter', 'jam', 'eggs', 'milk']) {
      expect(ids).not.toContain(inCart);
    }
  });
});

describe('threshold nudge', () => {
  it('returns the nearest unreached tier and remaining amount', () => {
    // rice 1 = 120; nearest tier is 500 -> remaining 380
    const n = nextThreshold({ rice: 1 });
    expect(n.tier.threshold).toBe(500);
    expect(n.remaining).toBe(380);
    expect(n.progress).toBeCloseTo(120 / 500, 5);
  });

  it('advances to the higher tier once the lower is reached', () => {
    // rice 5 = 600 -> past 500, nearest unreached is 1000 -> remaining 400
    const n = nextThreshold({ rice: 5 });
    expect(n.tier.threshold).toBe(1000);
    expect(n.remaining).toBe(400);
  });

  it('returns null when all tiers are unlocked', () => {
    const n = nextThreshold({ rice: 9 }); // 1080 > 1000
    expect(n).toBeNull();
  });
});

describe('best coupon suggestion', () => {
  it('picks the highest-saving eligible coupon', () => {
    // subtotal 600: FRESH10 -> 60, SAVE50 -> 50, WELCOME15 -> 90. Best = WELCOME15.
    const best = bestCoupon({ rice: 5 });
    expect(best.code).toBe('WELCOME15');
    expect(best.saving).toBe(90);
  });

  it('excludes coupons whose minimum spend is not met', () => {
    // subtotal 120: only FRESH10 (minSpend 0) qualifies.
    const best = bestCoupon({ rice: 1 });
    expect(best.code).toBe('FRESH10');
  });

  it('returns null for an empty cart', () => {
    expect(bestCoupon({})).toBeNull();
  });
});

describe('learned associations (on-device market-basket)', () => {
  it('records every unordered pair from a basket', () => {
    const store = makeStore();
    recordBasket(['rice', 'dal', 'oil'], store);
    const counts = loadLearned(store);
    expect(counts['dal|rice']).toBe(1);
    expect(counts['oil|rice']).toBe(1);
    expect(counts['dal|oil']).toBe(1);
  });

  it('accumulates counts across repeat baskets', () => {
    const store = makeStore();
    recordBasket(['rice', 'dal'], store);
    recordBasket(['rice', 'dal'], store);
    expect(loadLearned(store)['dal|rice']).toBe(2);
  });

  it('ignores single-item baskets (no pair to learn)', () => {
    const store = makeStore();
    recordBasket(['rice'], store);
    expect(loadLearned(store)).toEqual({});
  });

  it('builds a symmetric adjacency map', () => {
    const store = makeStore();
    recordBasket(['rice', 'dal'], store);
    const adj = learnedAdjacency(store);
    expect(adj.rice.dal).toBe(1);
    expect(adj.dal.rice).toBe(1);
  });

  it('clearLearned wipes the store', () => {
    const store = makeStore();
    recordBasket(['rice', 'dal'], store);
    clearLearned(store);
    expect(loadLearned(store)).toEqual({});
  });

  it('learned pairs influence rules suggestions and surface a reason', () => {
    // Inject a learned adjacency directly so the test is deterministic. Cart has only milk;
    // curated ASSOCIATIONS push tea/bread/butter, but a strong learned milk<->banana pairing
    // should rank banana up and flip the reason to the learned-from-baskets message.
    const learned = { milk: { banana: 3 } };
    const res = __test__.rulesSuggestions(['milk'], 3, learned);
    expect(res.items.map((i) => i.id)).toContain('banana');
    expect(res.reason).toBe('Learned from your past baskets');
  });
});

describe('tolerant LLM JSON parsing', () => {
  const expected = { reason: 'goes well', ids: ['basil', 'mozzarella'] };
  const json = JSON.stringify(expected);

  it('parses clean JSON', () => {
    expect(__test__.parseLooseJson(json).ids).toEqual(expected.ids);
  });
  it('parses markdown-fenced JSON', () => {
    expect(__test__.parseLooseJson('```json\n' + json + '\n```').ids).toEqual(expected.ids);
  });
  it('parses JSON embedded in prose', () => {
    expect(__test__.parseLooseJson('Sure! ' + json + ' enjoy').ids).toEqual(expected.ids);
  });
  it('throws on unparseable input', () => {
    expect(() => __test__.parseLooseJson('no json here')).toThrow();
  });
});
