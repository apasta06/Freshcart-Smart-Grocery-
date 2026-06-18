// Product catalog — Indian grocery store ("FreshCart"). Prices in INR (paise-safe integers avoided
// for readability; rounding handled centrally in logic/money.js).
//
// Each product carries a category so the discount engine can run category rules (e.g. BOGO on produce)
// and so the rules-based recommendation tier has structure to reason over.

export const PRODUCTS = [
  // Produce
  { id: 'tomato',    name: 'Tomatoes',         price: 40,  unit: '500 g', category: 'produce', emoji: '🍅' },
  { id: 'onion',     name: 'Onions',           price: 35,  unit: '1 kg',  category: 'produce', emoji: '🧅' },
  { id: 'basil',     name: 'Fresh Basil',      price: 25,  unit: 'bunch', category: 'produce', emoji: '🌿' },
  { id: 'spinach',   name: 'Spinach (Palak)',  price: 30,  unit: 'bunch', category: 'produce', emoji: '🥬' },
  { id: 'banana',    name: 'Bananas',          price: 50,  unit: 'dozen', category: 'produce', emoji: '🍌' },

  // Staples
  { id: 'rice',      name: 'Basmati Rice',     price: 120, unit: '1 kg',  category: 'staples', emoji: '🍚' },
  { id: 'atta',      name: 'Whole Wheat Atta', price: 60,  unit: '1 kg',  category: 'staples', emoji: '🌾' },
  { id: 'dal',       name: 'Toor Dal',         price: 95,  unit: '1 kg',  category: 'staples', emoji: '🫘' },
  { id: 'pasta',     name: 'Penne Pasta',      price: 85,  unit: '500 g', category: 'staples', emoji: '🍝' },

  // Dairy
  { id: 'milk',      name: 'Full Cream Milk',  price: 35,  unit: '500 ml',category: 'dairy',   emoji: '🥛' },
  { id: 'paneer',    name: 'Paneer',           price: 90,  unit: '200 g', category: 'dairy',   emoji: '🧀' },
  { id: 'mozzarella',name: 'Mozzarella',       price: 130, unit: '200 g', category: 'dairy',   emoji: '🧀' },
  { id: 'butter',    name: 'Butter',           price: 55,  unit: '100 g', category: 'dairy',   emoji: '🧈' },
  { id: 'curd',      name: 'Curd (Dahi)',      price: 40,  unit: '400 g', category: 'dairy',   emoji: '🥣' },

  // Bakery
  { id: 'bread',     name: 'Brown Bread',      price: 45,  unit: 'loaf',  category: 'bakery',  emoji: '🍞' },

  // Pantry
  { id: 'sauce',     name: 'Tomato Sauce',     price: 70,  unit: '200 g', category: 'pantry',  emoji: '🥫' },
  { id: 'oil',       name: 'Sunflower Oil',    price: 140, unit: '1 L',   category: 'pantry',  emoji: '🛢️' },
  { id: 'tea',       name: 'Masala Tea',       price: 110, unit: '250 g', category: 'pantry',  emoji: '🍵' },
  { id: 'jam',       name: 'Mixed Fruit Jam',  price: 95,  unit: '300 g', category: 'pantry',  emoji: '🍓' },
  { id: 'eggs',      name: 'Farm Eggs',        price: 75,  unit: '6 pcs', category: 'pantry',  emoji: '🥚' },
];

export const PRODUCT_BY_ID = Object.fromEntries(PRODUCTS.map((p) => [p.id, p]));

// Market-basket association graph: "people who bought X often add Y".
// This powers the offline rules-based recommendation tier (classic co-occurrence /
// market-basket analysis) when the local LLM is unavailable.
export const ASSOCIATIONS = {
  tomato:     ['basil', 'mozzarella', 'onion'],
  pasta:      ['sauce', 'mozzarella', 'basil'],
  bread:      ['butter', 'jam', 'eggs'],
  rice:       ['dal', 'oil', 'onion'],
  atta:       ['oil', 'paneer', 'curd'],
  milk:       ['tea', 'bread', 'butter'],
  paneer:     ['onion', 'tomato', 'curd'],
  basil:      ['mozzarella', 'tomato', 'pasta'],
  eggs:       ['bread', 'butter', 'milk'],
  tea:        ['milk', 'butter'],
  spinach:    ['paneer', 'onion'],
  banana:     ['milk', 'curd'],
  dal:        ['rice', 'oil'],
  sauce:      ['pasta', 'mozzarella'],
};

// A small set of "recipe completions" — used by both tiers to give a human reason
// ("you're one item from a Caprese salad") rather than a bare product suggestion.
export const RECIPES = [
  { name: 'Caprese Salad',  needs: ['tomato', 'basil', 'mozzarella'] },
  { name: 'Pasta Marinara', needs: ['pasta', 'sauce', 'basil'] },
  { name: 'Breakfast Set',  needs: ['bread', 'butter', 'eggs'] },
  { name: 'Dal Chawal',     needs: ['rice', 'dal', 'onion'] },
  { name: 'Palak Paneer',   needs: ['spinach', 'paneer', 'onion'] },
];

export const POPULAR = ['milk', 'bread', 'eggs', 'banana'];
