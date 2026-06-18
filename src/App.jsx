import { Leaf } from 'lucide-react';
import { useCart } from './hooks/useCart.js';
import ProductGrid from './components/ProductGrid.jsx';
import Suggestions from './components/Suggestions.jsx';
import Cart from './components/Cart.jsx';

export default function App() {
  const c = useCart();

  return (
    <div className="min-h-full">
      <header className="sticky top-0 z-20 backdrop-blur-md bg-white/70 border-b border-leaf-100">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="h-9 w-9 grid place-items-center rounded-xl bg-leaf-600 text-white">
              <Leaf size={18} />
            </span>
            <div className="leading-tight">
              <p className="font-display font-extrabold text-ink">FreshCart</p>
              <p className="text-[11px] text-leaf-700/60 -mt-0.5">Smart grocery · powered by on-device AI</p>
            </div>
          </div>
          <div className="text-sm text-leaf-700/70 hidden sm:block">
            {c.count > 0 ? `${c.count} item${c.count > 1 ? 's' : ''} in cart` : 'Free delivery over ₹500'}
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 grid lg:grid-cols-[1fr_360px] gap-8 items-start">
        <div>
          <ProductGrid cart={c.cart} onAdd={c.add} />
        </div>

        <aside className="space-y-5 lg:sticky lg:top-24">
          <Suggestions suggestions={c.suggestions} loading={c.suggLoading} onAdd={c.add} />
          <Cart
            cart={c.cart}
            lines={c.lines} count={c.count} subtotal={c.subtotal} bill={c.bill}
            coupon={c.coupon} setCoupon={c.setCoupon}
            couponError={c.couponError} setCouponError={c.setCouponError}
            onChangeQty={c.changeQty} onRemove={c.remove} onClear={c.clear}
            onCheckout={c.checkout}
          />
        </aside>
      </main>

      <footer className="max-w-6xl mx-auto px-4 sm:px-6 py-6 text-center text-xs text-leaf-700/50">
        Demo for evaluation · prices illustrative · suggestions adapt to availability of the local AI model.
      </footer>

      {/* Toast */}
      {c.toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-30 fade-in
          bg-ink text-white text-sm px-4 py-2.5 rounded-xl shadow-float">
          {c.toast}
        </div>
      )}
    </div>
  );
}
