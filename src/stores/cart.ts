import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface CartLine {
  product_id: string;
  name: string;
  barcode: string;
  unit_price: number;
  quantity: number;
  discount: number;
}

interface CartState {
  items: CartLine[];
  discount: number;
  addItem: (item: Omit<CartLine, 'quantity'> & { quantity?: number }) => void;
  updateQuantity: (product_id: string, quantity: number) => void;
  removeItem: (product_id: string) => void;
  setDiscount: (amount: number) => void;
  clear: () => void;
  getSubtotal: () => number;
  getTotal: () => number;
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      discount: 0,
      addItem: (item) => {
        const items = get().items;
        const existing = items.find(i => i.product_id === item.product_id);
        if (existing) {
          set({
            items: items.map(i =>
              i.product_id === item.product_id
                ? { ...i, quantity: i.quantity + (item.quantity ?? 1) }
                : i
            ),
          });
        } else {
          set({ items: [...items, { ...item, quantity: item.quantity ?? 1 }] });
        }
      },
      updateQuantity: (product_id, quantity) => {
        if (quantity <= 0) {
          set({ items: get().items.filter(i => i.product_id !== product_id) });
        } else {
          set({
            items: get().items.map(i =>
              i.product_id === product_id ? { ...i, quantity } : i
            ),
          });
        }
      },
      removeItem: (product_id) => {
        set({ items: get().items.filter(i => i.product_id !== product_id) });
      },
      setDiscount: (amount) => set({ discount: Math.max(0, amount) }),
      clear: () => set({ items: [], discount: 0 }),
      getSubtotal: () => {
        return get().items.reduce(
          (sum, i) => sum + (i.unit_price * i.quantity - i.discount),
          0
        );
      },
      getTotal: () => {
        return Math.max(0, get().getSubtotal() - get().discount);
      },
    }),
    {
      name: 'pos-cart',
      partialize: (state) => ({ items: state.items, discount: state.discount }),
    }
  )
);

// Selectors for convenience
export const selectSubtotal = (s: CartState) => s.getSubtotal();
export const selectTotal = (s: CartState) => s.getTotal();