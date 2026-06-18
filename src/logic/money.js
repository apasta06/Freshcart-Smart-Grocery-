// All currency math funnels through here so rounding is consistent and we never leak
// floating-point artifacts (e.g. 0.1 + 0.2) into displayed totals.

/** Round to 2 decimals, returning a Number. */
export function round2(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** Format a number as Indian Rupees, e.g. 1234.5 -> "₹1,234.50". */
export function formatINR(n) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(round2(n));
}
