'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { Barcode, Trash2, Plus, Minus, Search, CreditCard, Banknote, Tag, WifiOff, Database, Camera } from 'lucide-react';
import { useCartStore } from '@/stores/cart';
import { lookupProductByBarcode, searchProducts, createSale } from '@/app/actions/sales';
import { lookupProductOffline } from '@/lib/offline-sales';
import { computeCartOffer } from '@/app/actions/offers';
import { formatEGP } from '@/lib/utils';
import type { ActiveShift } from '@/app/actions/shifts';
import type { CurrentUser } from '@/lib/auth';
import { CartItem } from '@/components/pos/CartItem';
import { ProductSearch } from '@/components/pos/ProductSearch';
import { CheckoutDialog } from '@/components/pos/CheckoutDialog';
import { ReceiptDialog } from '@/components/pos/ReceiptDialog';
import { CameraBarcodeScanner } from '@/components/pos/CameraBarcodeScanner';
import { useRouter } from 'next/navigation';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { enqueueOp } from '@/lib/db';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';

interface Props {
  user: CurrentUser;
  shift: ActiveShift;
}

export function PosTerminal({ user, shift }: Props) {
  const cart = useCartStore();
  const router = useRouter();
  const isOnline = useOnlineStatus();
  const [searchOpen, setSearchOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [completedSale, setCompletedSale] = useState<any>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const [lastLookupSource, setLastLookupSource] = useState<'server' | 'cache' | null>(null);
  const [appliedOffer, setAppliedOffer] = useState<{ offer_id: string; offer_name: string; discount_amount: number } | null>(null);
  const barcodeRef = useRef<HTMLInputElement>(null);
  const [isPending, startTransition] = useTransition();

  // Focus barcode input on mount and after every change
  useEffect(() => {
    barcodeRef.current?.focus();
  }, [cart.items.length]);

  // Keyboard shortcuts
  useKeyboardShortcuts({
    onOpenSearch: () => setSearchOpen(true),
    onFocusCheckout: () => {
      if (cart.items.length > 0) setCheckoutOpen(true);
    },
    barcodeRef,
  });

  // Auto-compute applicable offer when cart changes
  useEffect(() => {
    if (cart.items.length === 0) {
      setAppliedOffer(null);
      return;
    }

    const t = setTimeout(async () => {
      const result = await computeCartOffer(
        cart.items.map(i => ({
          product_id: i.product_id,
          quantity: i.quantity,
          unit_price: i.unit_price,
        }))
      );
      setAppliedOffer(result);
    }, 200);

    return () => clearTimeout(t);
  }, [cart.items]);

  async function handleBarcodeSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const barcode = String(formData.get('barcode') ?? '').trim();
    if (!barcode) return;

    // Offline-aware lookup
    const { product, source } = await lookupProductOffline(barcode);
    setLastLookupSource(source);

    if (!product) {
      setLastError(`❌ الباركود غير موجود: ${barcode}`);
      e.currentTarget.reset();
      barcodeRef.current?.focus();
      return;
    }

    if (product.stock <= 0) {
      setLastError(`❌ المنتج "${product.name}" خلص من المخزون`);
      e.currentTarget.reset();
      barcodeRef.current?.focus();
      return;
    }

    cart.addItem({
      product_id: product.id,
      name: product.name,
      barcode: product.barcode,
      unit_price: Number(product.price),
      quantity: 1,
      discount: 0,
    });

    setLastError(null);
    e.currentTarget.reset();
    barcodeRef.current?.focus();
  }

  function handleCheckout(paid: number) {
    setLastError(null);
    startTransition(async () => {
      const items = cart.items.map(i => ({
        product_id: i.product_id,
        quantity: i.quantity,
        unit_price: i.unit_price,
        discount: i.discount,
      }));

      const salePayload = {
        shift_id: shift.id,
        customer_id: null,
        items,
        discount: cart.discount + (appliedOffer ? Number(appliedOffer.discount_amount) : 0),
        paid,
        payment_method: 'cash' as const,
      };

      // If offline, queue the sale
      if (!isOnline) {
        const idempotencyKey = crypto.randomUUID();
        await enqueueOp('sale.create', { ...salePayload, user_id: user.id });

        // Optimistic UI: pretend the sale succeeded
        cart.clear();
        setAppliedOffer(null);
        setCheckoutOpen(false);
        setCompletedSale({
          id: idempotencyKey,
          invoice_number: 'OFFLINE-' + Date.now(),
          total: paid - (paid - (items.reduce((s, i) => s + i.unit_price * i.quantity, 0) - salePayload.discount)),
          paid,
          change_due: paid - (items.reduce((s, i) => s + i.unit_price * i.quantity, 0) - salePayload.discount),
          payment_method: 'cash',
          created_at: new Date().toISOString(),
        });
        setLastError(null);
        return;
      }

      const result = await createSale(salePayload);

      if (result.error) {
        setLastError(result.error);
        setCheckoutOpen(false);
        return;
      }

      cart.clear();
      setAppliedOffer(null);
      setCheckoutOpen(false);
      setCompletedSale(result.sale);
      router.refresh();
    });
  }

  return (
    <div className="h-full grid grid-cols-1 lg:grid-cols-[1fr_400px] gap-4 p-4">
      {!isOnline && (
        <div className="lg:col-span-2 bg-amber-50 border border-amber-300 rounded-lg p-3 flex items-center gap-2 text-amber-800">
          <WifiOff size={16} />
          <div className="text-sm">
            <strong>وضع أوفلاين:</strong> المبيعات هتتسجل محلياً وتترفع تلقائياً لما النت يرجع.
          </div>
        </div>
      )}

      {/* LEFT: Scanner + Products */}
      <div className="flex flex-col gap-4 min-h-0">
        {/* Barcode scanner */}
        <form onSubmit={handleBarcodeSubmit} className="card !p-4">
          <label className="block text-sm font-semibold text-slate-700 mb-2">
            <Barcode size={16} className="inline-block ml-1" />
            مسح الباركود
          </label>
          <div className="flex gap-2">
            <input
              ref={barcodeRef}
              name="barcode"
              type="text"
              autoComplete="off"
              placeholder="امسح الباركود أو اكتبه يدوي..."
              className="input text-lg"
            />
            <button type="submit" className="btn-primary">إضافة</button>
            <button
              type="button"
              onClick={() => setCameraOpen(true)}
              className="btn-secondary"
              title="مسح بالكاميرا"
            >
              <Camera size={16} />
            </button>
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="btn-secondary"
            >
              <Search size={16} />
              بحث
            </button>
          </div>
          {lastError && (
            <div className="mt-2 text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">
              {lastError}
            </div>
          )}
          {lastLookupSource === 'cache' && (
            <div className="mt-2 text-xs text-amber-700 bg-amber-50 rounded-lg px-3 py-1.5 flex items-center gap-1">
              <Database size={12} />
              البيانات من الكاش المحلي (أوفلاين)
            </div>
          )}
        </form>

        {/* Cart items list */}
        <div className="card flex-1 !p-0 overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-bold text-slate-900">
              السلة ({cart.items.length} منتج)
            </h2>
            {cart.items.length > 0 && (
              <button
                onClick={() => cart.clear()}
                className="text-sm text-red-600 hover:text-red-700 flex items-center gap-1"
              >
                <Trash2 size={14} />
                مسح الكل
              </button>
            )}
          </div>

          <div className="flex-1 overflow-auto p-4">
            {cart.items.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-slate-400">
                <Barcode size={48} />
                <p className="mt-3 text-sm">امسح باركود منتج للبدء</p>
              </div>
            ) : (
              <div className="space-y-2">
                {cart.items.map(item => (
                  <CartItem key={item.product_id} item={item} />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* RIGHT: Totals + Actions */}
      <div className="flex flex-col gap-4">
        <div className="card">
          <h2 className="font-bold text-slate-900 mb-4">ملخص الفاتورة</h2>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-600">المجموع الفرعي</span>
              <span className="font-semibold">{formatEGP(cart.getSubtotal())}</span>
            </div>

            {appliedOffer && Number(appliedOffer.discount_amount) > 0 && (
              <div className="flex justify-between text-green-700 bg-green-50 -mx-1 px-2 py-1.5 rounded">
                <span className="flex items-center gap-1">
                  <Tag size={12} />
                  عرض: {appliedOffer.offer_name}
                </span>
                <span className="font-semibold">-{formatEGP(appliedOffer.discount_amount)}</span>
              </div>
            )}

            <div className="flex justify-between items-center">
              <span className="text-slate-600">خصم يدوي</span>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => cart.setDiscount(Math.max(0, cart.discount - 5))}
                  className="p-1 rounded bg-slate-100 hover:bg-slate-200"
                >
                  <Minus size={12} />
                </button>
                <input
                  type="number"
                  value={cart.discount}
                  onChange={e => cart.setDiscount(parseFloat(e.target.value) || 0)}
                  className="w-20 input text-center !py-1 !text-sm"
                  min={0}
                />
                <button
                  onClick={() => cart.setDiscount(cart.discount + 5)}
                  className="p-1 rounded bg-slate-100 hover:bg-slate-200"
                >
                  <Plus size={12} />
                </button>
              </div>
            </div>
            <div className="flex justify-between text-xs text-slate-500">
              <span>المجموع بعد الخصم</span>
              <span>{formatEGP(Math.max(0, cart.getSubtotal() - Number(appliedOffer?.discount_amount ?? 0) - cart.discount))}</span>
            </div>
            <div className="border-t border-slate-200 pt-3 mt-3">
              <div className="flex justify-between text-lg font-bold">
                <span>الإجمالي</span>
                <span className="text-brand-600">
                  {formatEGP(cart.getTotal())}
                </span>
              </div>
            </div>
          </div>

          <button
            onClick={() => setCheckoutOpen(true)}
            disabled={cart.items.length === 0 || isPending}
            className="btn-primary w-full mt-4 !py-3 !text-base"
          >
            <CreditCard size={18} />
            إتمام الدفع
          </button>

          <div className="mt-3 flex items-center gap-2 text-xs text-slate-500">
            <Banknote size={14} />
            <span>الكاشير: {user.full_name}</span>
          </div>

          <div className="mt-2 pt-2 border-t border-slate-200 text-[10px] text-slate-400 flex flex-wrap gap-2">
            <span><kbd className="px-1 bg-slate-100 rounded">F1</kbd> مسح</span>
            <span><kbd className="px-1 bg-slate-100 rounded">F2</kbd> بحث</span>
            <span><kbd className="px-1 bg-slate-100 rounded">F4</kbd> خصم 10%</span>
            <span><kbd className="px-1 bg-slate-100 rounded">F5</kbd> دفع</span>
          </div>
        </div>

        {/* Quick stats */}
        <div className="card !p-4 text-xs text-slate-600">
          <div className="font-semibold text-slate-900 mb-2">شفت حالي</div>
          <div className="space-y-1">
            <div className="flex justify-between">
              <span>فُتح:</span>
              <span>{new Date(shift.opened_at).toLocaleTimeString('ar-EG')}</span>
            </div>
            <div className="flex justify-between">
              <span>نقدية أول الشفت:</span>
              <span>{formatEGP(shift.opening_cash)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Dialogs */}
      {searchOpen && (
        <ProductSearch
          onClose={() => setSearchOpen(false)}
          onPick={(product) => {
            cart.addItem({
              product_id: product.id,
              name: product.name,
              barcode: product.barcode,
              unit_price: Number(product.price),
              quantity: 1,
              discount: 0,
            });
            setSearchOpen(false);
            barcodeRef.current?.focus();
          }}
        />
      )}

      {cameraOpen && (
        <CameraBarcodeScanner
          onClose={() => setCameraOpen(false)}
          onScan={(barcode) => {
            setCameraOpen(false);
            // Submit the scanned barcode
            const form = barcodeRef.current?.form;
            if (form) {
              const input = form.elements.namedItem('barcode') as HTMLInputElement;
              if (input) input.value = barcode;
              form.requestSubmit();
            }
          }}
        />
      )}

      {checkoutOpen && (
        <CheckoutDialog
          total={cart.getTotal()}
          isPending={isPending}
          onConfirm={handleCheckout}
          onClose={() => setCheckoutOpen(false)}
        />
      )}

      {completedSale && (
        <ReceiptDialog
          sale={completedSale}
          onClose={() => {
            setCompletedSale(null);
            barcodeRef.current?.focus();
          }}
        />
      )}
    </div>
  );
}