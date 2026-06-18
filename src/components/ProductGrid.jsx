import { useState, useMemo } from 'react';
import { Plus, Check } from 'lucide-react';
import { PRODUCTS } from '../data/catalog.js';
import { formatINR } from '../logic/money.js';

const CATEGORIES = ['all', 'produce', 'staples', 'dairy', 'bakery', 'pantry'];
const LABELS = { all: 'All', produce: 'Produce', staples: 'Staples', dairy: 'Dairy', bakery: 'Bakery', pantry: 'Pantry' };

export default function ProductGrid({ cart, onAdd }) {
  const [active, setActive] = useState('all');

  const shown = useMemo(
    () => (active === 'all' ? PRODUCTS : PRODUCTS.filter((p) => p.category === active)),
    [active]
  );

  return (
    <section>
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-display text-xl font-bold text-ink">Shop fresh</h2>
        <span className="text-sm text-leaf-700/70">{PRODUCTS.length} items</span>
      </div>

      <div className="flex gap-2 flex-wrap mb-5">
        {CATEGORIES.map((c) => (
          <button
            key={c}
            onClick={() => setActive(c)}
            className={`px-3.5 py-1.5 rounded-full text-sm font-medium transition
              ${active === c
                ? 'bg-leaf-600 text-white shadow-sm'
                : 'bg-white text-leaf-800 ring-1 ring-leaf-200 hover:ring-leaf-300'}`}
          >
            {LABELS[c]}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
        {shown.map((p) => {
          const inCart = cart[p.id] > 0;
          return (
            <article
              key={p.id}
              className="group bg-white rounded-2xl p-4 shadow-card ring-1 ring-black/[0.03]
                         flex flex-col hover:shadow-float hover:-translate-y-0.5 transition"
            >
              <div className="text-4xl mb-2 select-none" aria-hidden>{p.emoji}</div>
              <h3 className="font-semibold text-ink leading-tight">{p.name}</h3>
              <p className="text-xs text-leaf-700/60 mb-3">{p.unit}</p>
              <div className="mt-auto flex items-center justify-between">
                <span className="font-display font-bold text-ink">{formatINR(p.price)}</span>
                <button
                  onClick={() => onAdd(p.id, 1)}
                  aria-label={`Add ${p.name} to cart`}
                  className={`h-9 w-9 grid place-items-center rounded-xl transition focus:outline-none
                    focus-visible:ring-2 focus-visible:ring-leaf-500 focus-visible:ring-offset-2
                    ${inCart
                      ? 'bg-leaf-100 text-leaf-700'
                      : 'bg-leaf-600 text-white hover:bg-leaf-700 active:scale-95'}`}
                >
                  {inCart ? <Check size={18} /> : <Plus size={18} />}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
