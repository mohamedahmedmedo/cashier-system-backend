'use client';

import { useEffect } from 'react';
import { useCartStore } from '@/stores/cart';

/**
 * Global keyboard shortcuts for POS:
 *
 *  F1: Focus barcode input
 *  F2: Open product search
 *  F3: Focus next empty cart item
 *  F4: Apply quick discount (10%)
 *  F5: Focus checkout
 *  Esc: Clear cart / close dialog
 *  Enter (in barcode): submit scan
 *  + / -: increment/decrement selected quantity
 *  Delete: remove selected item
 */
export function useKeyboardShortcuts({
  onOpenSearch,
  onFocusCheckout,
  barcodeRef,
}: {
  onOpenSearch: () => void;
  onFocusCheckout: () => void;
  barcodeRef: React.RefObject<HTMLInputElement | null>;
}) {
  const cart = useCartStore();

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      // Don't intercept if user is typing in an input/textarea
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') {
        // Only Esc from inside inputs
        if (e.key === 'Escape' && target === barcodeRef.current) {
          (target as HTMLInputElement).blur();
        }
        return;
      }

      switch (e.key) {
        case 'F1':
          e.preventDefault();
          barcodeRef.current?.focus();
          break;
        case 'F2':
          e.preventDefault();
          onOpenSearch();
          break;
        case 'F4':
          e.preventDefault();
          const subtotal = cart.getSubtotal();
          cart.setDiscount(Math.round(subtotal * 0.1));
          break;
        case 'F5':
          e.preventDefault();
          onFocusCheckout();
          break;
        case 'Escape':
          if (cart.items.length > 0 && confirm('مسح السلة كلها؟')) {
            cart.clear();
          }
          break;
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [cart, onOpenSearch, onFocusCheckout, barcodeRef]);
}