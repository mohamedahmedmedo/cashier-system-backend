'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Edit, Trash2, Power, Tag, Calendar, Clock } from 'lucide-react';
import {
  createOffer,
  updateOffer,
  toggleOfferActive,
  deleteOffer,
} from '@/app/actions/offers';
import { formatEGP, formatDate } from '@/lib/utils';

interface Offer {
  id: string;
  name: string;
  description: string | null;
  type: 'percentage' | 'fixed_amount' | 'buy_x_get_y';
  value: number;
  min_quantity: number;
  free_quantity: number;
  applies_to: 'cart' | 'product' | 'category';
  valid_from: string | null;
  valid_to: string | null;
  valid_days: number[] | null;
  valid_time_from: string | null;
  valid_time_to: string | null;
  min_cart_total: number;
  max_discount: number | null;
  priority: number;
  is_active: boolean;
  created_at: string;
  targets: { product_id: string | null; category_id: string | null }[];
}

interface Category {
  id: string;
  name: string;
}

const DAY_LABELS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

export function OffersView({
  offers,
  categories,
}: {
  offers: Offer[];
  categories: Category[];
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<Offer | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Tag size={24} />
            العروض والتخفيضات
          </h1>
          <p className="text-slate-600 mt-1">{offers.length} عرض مسجل</p>
        </div>
        <button
          onClick={() => { setCreating(true); setEditing(null); setError(null); }}
          className="btn-primary"
        >
          <Plus size={16} />
          عرض جديد
        </button>
      </div>

      {offers.length === 0 ? (
        <div className="card text-center py-12">
          <Tag size={48} className="mx-auto text-slate-300 mb-3" />
          <p className="text-slate-500">لا توجد عروض. ابدأ بإنشاء عرض جديد.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {offers.map(o => (
            <div key={o.id} className={`card ${!o.is_active ? 'opacity-60' : ''}`}>
              <div className="flex items-start justify-between mb-3">
                <div>
                  <h3 className="font-bold text-slate-900">{o.name}</h3>
                  {o.description && (
                    <p className="text-xs text-slate-500 mt-1">{o.description}</p>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => {
                      startTransition(async () => {
                        await toggleOfferActive(o.id, !o.is_active);
                        router.refresh();
                      });
                    }}
                    className="btn-ghost p-1.5"
                    title={o.is_active ? 'تعطيل' : 'تفعيل'}
                  >
                    <Power size={14} className={o.is_active ? 'text-green-600' : 'text-slate-400'} />
                  </button>
                  <button
                    onClick={() => { setEditing(o); setCreating(false); setError(null); }}
                    className="btn-ghost p-1.5"
                  >
                    <Edit size={14} />
                  </button>
                  <button
                    onClick={() => {
                      if (!confirm('حذف العرض نهائياً؟')) return;
                      startTransition(async () => {
                        await deleteOffer(o.id);
                        router.refresh();
                      });
                    }}
                    className="btn-ghost p-1.5 text-red-600"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>

              <div className="space-y-1 text-sm">
                <div className="flex items-center gap-2">
                  <span className="badge-info">{offerTypeLabel(o.type)}</span>
                  <span className="font-bold text-brand-700">{offerValueLabel(o)}</span>
                </div>

                {(o.valid_from || o.valid_to) && (
                  <div className="flex items-center gap-1 text-xs text-slate-600">
                    <Calendar size={12} />
                    {o.valid_from && `${formatDate(o.valid_from)} -`}
                    {o.valid_to ? formatDate(o.valid_to) : 'بلا نهاية'}
                  </div>
                )}

                {(o.valid_time_from || o.valid_time_to) && (
                  <div className="flex items-center gap-1 text-xs text-slate-600">
                    <Clock size={12} />
                    {o.valid_time_from} - {o.valid_time_to}
                  </div>
                )}

                {o.valid_days && o.valid_days.length > 0 && (
                  <div className="text-xs text-slate-600">
                    أيام: {o.valid_days.map(d => DAY_LABELS[d]).join(', ')}
                  </div>
                )}

                {o.min_cart_total > 0 && (
                  <div className="text-xs text-slate-600">
                    الحد الأدنى للسلة: {formatEGP(o.min_cart_total)}
                  </div>
                )}

                {o.max_discount && (
                  <div className="text-xs text-slate-600">
                    أقصى خصم: {formatEGP(o.max_discount)}
                  </div>
                )}

                {o.priority > 0 && (
                  <div className="text-xs text-slate-600">
                    الأولوية: {o.priority}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {(creating || editing) && (
        <OfferFormDialog
          offer={editing}
          categories={categories}
          isPending={isPending}
          error={error}
          onClose={() => { setEditing(null); setCreating(false); setError(null); }}
          onSave={(data) => {
            startTransition(async () => {
              const fn = editing ? updateOffer(editing.id, data) : createOffer(data);
              const result = await fn;
              if (result.error) {
                setError(result.error);
              } else {
                setEditing(null);
                setCreating(false);
                router.refresh();
              }
            });
          }}
        />
      )}
    </div>
  );
}

function offerTypeLabel(type: Offer['type']) {
  if (type === 'percentage') return 'خصم نسبة';
  if (type === 'fixed_amount') return 'خصم مبلغ';
  return 'اشتري واحصل';
}

function offerValueLabel(o: Offer) {
  if (o.type === 'percentage') return `${o.value}%`;
  if (o.type === 'fixed_amount') return formatEGP(o.value);
  return `${o.min_quantity}+${o.free_quantity}`;
}

function OfferFormDialog({
  offer, categories, isPending, error, onClose, onSave,
}: {
  offer: Offer | null;
  categories: Category[];
  isPending: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (data: any) => void;
}) {
  const [name, setName] = useState(offer?.name ?? '');
  const [description, setDescription] = useState(offer?.description ?? '');
  const [type, setType] = useState<Offer['type']>(offer?.type ?? 'percentage');
  const [value, setValue] = useState(offer?.value?.toString() ?? '10');
  const [minQty, setMinQty] = useState(offer?.min_quantity?.toString() ?? '1');
  const [freeQty, setFreeQty] = useState(offer?.free_quantity?.toString() ?? '0');
  const [appliesTo, setAppliesTo] = useState(offer?.applies_to ?? 'cart');
  const [validFrom, setValidFrom] = useState(offer?.valid_from ?? '');
  const [validTo, setValidTo] = useState(offer?.valid_to ?? '');
  const [validDays, setValidDays] = useState<number[]>(offer?.valid_days ?? []);
  const [validTimeFrom, setValidTimeFrom] = useState(offer?.valid_time_from ?? '');
  const [validTimeTo, setValidTimeTo] = useState(offer?.valid_time_to ?? '');
  const [minCartTotal, setMinCartTotal] = useState(offer?.min_cart_total?.toString() ?? '0');
  const [maxDiscount, setMaxDiscount] = useState(offer?.max_discount?.toString() ?? '');
  const [priority, setPriority] = useState(offer?.priority?.toString() ?? '0');
  const [categoryIds, setCategoryIds] = useState<string[]>(
    (offer?.targets ?? []).map(t => t.category_id).filter(Boolean) as string[]
  );

  function toggleDay(d: number) {
    setValidDays(prev =>
      prev.includes(d) ? prev.filter(x => x !== d) : [...prev, d].sort()
    );
  }

  function toggleCategory(id: string) {
    setCategoryIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    onSave({
      name,
      description: description || undefined,
      type,
      value: parseFloat(value) || 0,
      min_quantity: parseInt(minQty) || 1,
      free_quantity: parseInt(freeQty) || 0,
      applies_to: appliesTo,
      valid_from: validFrom || null,
      valid_to: validTo || null,
      valid_days: validDays.length > 0 ? validDays : null,
      valid_time_from: validTimeFrom || null,
      valid_time_to: validTimeTo || null,
      min_cart_total: parseFloat(minCartTotal) || 0,
      max_discount: maxDiscount ? parseFloat(maxDiscount) : null,
      priority: parseInt(priority) || 0,
      category_ids: appliesTo === 'category' ? categoryIds : [],
    });
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-auto" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl my-8" onClick={e => e.stopPropagation()}>
        <div className="p-6 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-xl font-bold">{offer ? `تعديل: ${offer.name}` : 'عرض جديد'}</h2>
          <button onClick={onClose} className="btn-ghost p-2">✕</button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[70vh] overflow-auto">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">اسم العرض *</label>
            <input value={name} onChange={e => setName(e.target.value)} required className="input" />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">وصف</label>
            <textarea value={description} onChange={e => setDescription(e.target.value)} className="input min-h-[50px]" />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">نوع الخصم *</label>
              <select value={type} onChange={e => setType(e.target.value as Offer['type'])} className="input">
                <option value="percentage">نسبة %</option>
                <option value="fixed_amount">مبلغ ثابت</option>
                <option value="buy_x_get_y">اشتري واحصل</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {type === 'percentage' ? 'النسبة %' : type === 'fixed_amount' ? 'المبلغ' : 'مجاني'}
              </label>
              <input
                type="number"
                step="0.01"
                value={value}
                onChange={e => setValue(e.target.value)}
                className="input"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">الأولوية</label>
              <input type="number" value={priority} onChange={e => setPriority(e.target.value)} className="input" />
            </div>
          </div>

          {type === 'buy_x_get_y' && (
            <div className="grid grid-cols-2 gap-3 bg-amber-50 p-3 rounded-lg">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">اشتري X</label>
                <input type="number" value={minQty} onChange={e => setMinQty(e.target.value)} className="input" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">واحصل على Y مجاناً</label>
                <input type="number" value={freeQty} onChange={e => setFreeQty(e.target.value)} className="input" />
              </div>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">ينطبق على</label>
            <select value={appliesTo} onChange={e => setAppliesTo(e.target.value as any)} className="input">
              <option value="cart">السلة كلها</option>
              <option value="category">فئة محددة</option>
            </select>
          </div>

          {appliesTo === 'category' && categories.length > 0 && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">الفئات</label>
              <div className="flex flex-wrap gap-2">
                {categories.map(c => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => toggleCategory(c.id)}
                    className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                      categoryIds.includes(c.id)
                        ? 'bg-brand-600 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">صالح من</label>
              <input type="date" value={validFrom} onChange={e => setValidFrom(e.target.value)} className="input" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">صالح حتى</label>
              <input type="date" value={validTo} onChange={e => setValidTo(e.target.value)} className="input" />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">أيام الأسبوع</label>
            <div className="flex flex-wrap gap-1">
              {DAY_LABELS.map((label, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => toggleDay(i)}
                  className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                    validDays.includes(i)
                      ? 'bg-brand-600 text-white'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {label.slice(0, 3)}
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-500 mt-1">فاضي = كل الأيام</p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">من الساعة</label>
              <input type="time" value={validTimeFrom} onChange={e => setValidTimeFrom(e.target.value)} className="input" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">إلى الساعة</label>
              <input type="time" value={validTimeTo} onChange={e => setValidTimeTo(e.target.value)} className="input" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">الحد الأدنى للسلة</label>
              <input
                type="number"
                step="0.01"
                value={minCartTotal}
                onChange={e => setMinCartTotal(e.target.value)}
                className="input"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">أقصى خصم</label>
              <input
                type="number"
                step="0.01"
                value={maxDiscount}
                onChange={e => setMaxDiscount(e.target.value)}
                className="input"
                placeholder="بلا حدود"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="flex gap-2 justify-end pt-4 border-t border-slate-200">
            <button type="button" onClick={onClose} className="btn-secondary">إلغاء</button>
            <button type="submit" disabled={isPending} className="btn-primary">
              {isPending ? 'جاري...' : 'حفظ'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}