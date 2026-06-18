import { useState } from 'react';
import { Minus, Plus, Trash2, Tag, X, ShoppingCart, Sparkles, TrendingUp } from 'lucide-react';
import { formatINR } from '../logic/money.js';
import { validateCoupon, COUPONS, nextThreshold, bestCoupon } from '../logic/discount.js';

function Stepper({ qty, onDec, onInc }) {
  return (
    <div className="inline-flex items-center rounded-lg ring-1 ring-leaf-200 overflow-hidden">
      <button onClick={onDec} aria-label="Decrease quantity"
        className="h-7 w-7 grid place-items-center hover:bg-leaf-50 active:scale-95 transition">
        <Minus size={14} />
      </button>
      <span className="w-8 text-center text-sm font-semibold tabular-nums">{qty}</span>
      <button onClick={onInc} aria-label="Increase quantity"
        className="h-7 w-7 grid place-items-center hover:bg-leaf-50 active:scale-95 transition">
        <Plus size={14} />
      </button>
    </div>
  );
}

export default function Cart({ cart, lines, count, subtotal, bill, coupon, setCoupon, couponError, setCouponError, onChangeQty, onRemove, onClear, onCheckout }) {
  const [draft, setDraft] = useState('');

  const applyCoupon = () => {
    const res = validateCoupon(draft, subtotal);
    if (!res.ok) { setCouponError(res.reason); return; }
    setCoupon(res.coupon.code);
    setCouponError('');
    setDraft('');
  };

  const removeCoupon = () => { setCoupon(''); setCouponError(''); };

  // Threshold nudge + best-coupon suggestion (both pure, derived from the cart).
  const nudge = nextThreshold(cart, coupon);
  const suggestedCoupon = bestCoupon(cart);
  // Only suggest a coupon if it's not the one already applied.
  const showCouponSuggestion =
    suggestedCoupon && (!bill.appliedCoupon || bill.appliedCoupon.code !== suggestedCoupon.code);

  const applySuggested = () => {
    if (!suggestedCoupon) return;
    setCoupon(suggestedCoupon.code);
    setCouponError('');
    setDraft('');
  };

  return (
    <section className="bg-white rounded-2xl shadow-card ring-1 ring-black/[0.03] p-5 flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-display font-bold text-ink flex items-center gap-2">
          <ShoppingCart size={18} className="text-leaf-600" />
          Your cart
          {count > 0 && (
            <span className="text-xs font-semibold bg-leaf-600 text-white rounded-full px-2 py-0.5">{count}</span>
          )}
        </h3>
        {count > 0 && (
          <button onClick={onClear} className="text-xs text-leaf-700/60 hover:text-red-500 transition">Clear</button>
        )}
      </div>

      {lines.length === 0 ? (
        <div className="py-10 text-center">
          <div className="text-4xl mb-2">🛒</div>
          <p className="text-ink font-medium">Your cart is empty</p>
          <p className="text-sm text-leaf-700/60">Add items to see your total and smart picks.</p>
        </div>
      ) : (
        <>
          <ul className="space-y-3 mb-4 max-h-[280px] overflow-auto pr-1">
            {lines.map((li) => (
              <li key={li.id} className="flex items-center gap-3">
                <span className="text-2xl" aria-hidden>{li.emoji}</span>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-ink text-sm truncate">{li.name}</p>
                  <p className="text-xs text-leaf-700/60">{formatINR(li.price)} · {li.unit}</p>
                </div>
                <Stepper qty={li.qty}
                  onDec={() => onChangeQty(li.id, li.qty - 1)}
                  onInc={() => onChangeQty(li.id, li.qty + 1)} />
                <span className="w-16 text-right text-sm font-semibold tabular-nums">{formatINR(li.lineTotal)}</span>
                <button onClick={() => onRemove(li.id)} aria-label={`Remove ${li.name}`}
                  className="text-leaf-700/40 hover:text-red-500 transition">
                  <Trash2 size={15} />
                </button>
              </li>
            ))}
          </ul>

          {/* Coupon */}
          <div className="border-t border-leaf-100 pt-4 mb-3">
            {/* Auto-suggested best coupon — one tap to apply the biggest available saving. */}
            {showCouponSuggestion && (
              <button
                onClick={applySuggested}
                className="w-full mb-2 flex items-center justify-between gap-2 rounded-lg
                           bg-violet-50 ring-1 ring-violet-200 px-3 py-2 text-left
                           hover:bg-violet-100 transition group"
              >
                <span className="text-sm text-violet-800 inline-flex items-center gap-1.5 min-w-0">
                  <Sparkles size={14} className="shrink-0" />
                  <span className="truncate">
                    Apply <strong>{suggestedCoupon.code}</strong> to save {formatINR(suggestedCoupon.saving)}
                  </span>
                </span>
                <span className="text-xs font-semibold text-violet-700 shrink-0 group-hover:underline">Apply</span>
              </button>
            )}
            {bill.appliedCoupon ? (
              <div className="flex items-center justify-between bg-leaf-50 rounded-lg px-3 py-2">
                <span className="text-sm font-medium text-leaf-700 inline-flex items-center gap-1.5">
                  <Tag size={14} /> {bill.appliedCoupon.code} applied
                </span>
                <button onClick={removeCoupon} aria-label="Remove coupon"
                  className="text-leaf-700/60 hover:text-red-500"><X size={15} /></button>
              </div>
            ) : (
              <>
                <div className="flex gap-2">
                  <input
                    value={draft}
                    onChange={(e) => { setDraft(e.target.value); if (couponError) setCouponError(''); }}
                    onKeyDown={(e) => e.key === 'Enter' && applyCoupon()}
                    placeholder="Coupon code"
                    className="flex-1 rounded-lg ring-1 ring-leaf-200 px-3 py-2 text-sm
                               focus:outline-none focus:ring-2 focus:ring-leaf-500 uppercase placeholder:normal-case placeholder:text-leaf-700/40"
                  />
                  <button onClick={applyCoupon}
                    className="px-4 rounded-lg bg-leaf-600 text-white text-sm font-medium hover:bg-leaf-700 active:scale-95 transition">
                    Apply
                  </button>
                </div>
                {couponError
                  ? <p className="text-xs text-red-500 mt-1.5">{couponError}</p>
                  : <p className="text-xs text-leaf-700/50 mt-1.5">Try {Object.keys(COUPONS).join(', ')}</p>}
              </>
            )}
          </div>

          {/* Threshold nudge — shows how close the basket is to the next auto-discount tier. */}
          {nudge && (
            <div className="mb-3 rounded-xl bg-leaf-50 ring-1 ring-leaf-100 px-3 py-2.5">
              <p className="text-xs text-leaf-800 mb-1.5 inline-flex items-center gap-1.5">
                <TrendingUp size={13} className="text-leaf-600" />
                Add <strong>{formatINR(nudge.remaining)}</strong> more for <strong>{nudge.tier.percent}% off</strong>
              </p>
              <div className="h-1.5 rounded-full bg-leaf-200 overflow-hidden" role="progressbar"
                aria-valuenow={Math.round(nudge.progress * 100)} aria-valuemin={0} aria-valuemax={100}>
                <div className="h-full bg-leaf-600 rounded-full transition-all duration-500"
                  style={{ width: `${Math.round(nudge.progress * 100)}%` }} />
              </div>
            </div>
          )}

          {/* Bill */}
          <div className="border-t border-leaf-100 pt-4 space-y-1.5 text-sm">
            <Row label="Subtotal" value={formatINR(bill.gross)} />
            {bill.breakdown.map((b, i) => (
              <Row key={i} label={b.label} value={`– ${formatINR(b.amount)}`} accent />
            ))}
            {bill.totalSavings > 0 && (
              <Row label="You save" value={`– ${formatINR(bill.totalSavings)}`} strong accent />
            )}
            <div className="flex items-center justify-between pt-2 mt-1 border-t border-leaf-100">
              <span className="font-display font-bold text-ink">Total</span>
              <span className="font-display font-extrabold text-xl text-leaf-700 tabular-nums">
                {formatINR(bill.finalTotal)}
              </span>
            </div>
          </div>

          <button onClick={onCheckout} className="mt-4 w-full h-11 rounded-xl bg-ink text-white font-semibold
            hover:bg-leaf-900 active:scale-[0.99] transition">
            Checkout · {formatINR(bill.finalTotal)}
          </button>
        </>
      )}
    </section>
  );
}

function Row({ label, value, accent, strong }) {
  return (
    <div className="flex items-center justify-between">
      <span className={`${strong ? 'font-semibold ' : ''}${accent ? 'text-leaf-600' : 'text-leaf-700/70'}`}>{label}</span>
      <span className={`tabular-nums ${accent ? 'text-leaf-600' : 'text-ink'} ${strong ? 'font-semibold' : ''}`}>{value}</span>
    </div>
  );
}
