'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Plus, Search, Phone, UserCircle, Eye } from 'lucide-react';
import { createCustomer } from '@/app/actions/customers';
import { formatEGP, formatDate } from '@/lib/utils';

interface Customer {
  id: string;
  name: string;
  phone: string | null;
  total_purchases: number;
  created_at: string;
}

export function CustomersView({
  customers,
  initialSearch,
}: {
  customers: Customer[];
  initialSearch: string;
}) {
  const router = useRouter();
  const [search, setSearch] = useState(initialSearch);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSearch(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const url = new URL(window.location.href);
    if (search) url.searchParams.set('search', search);
    else url.searchParams.delete('search');
    router.push(url.pathname + url.search);
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <UserCircle size={24} />
            العملاء
          </h1>
          <p className="text-slate-600 mt-1">{customers.length} عميل</p>
        </div>
        <button
          onClick={() => { setCreating(true); setError(null); }}
          className="btn-primary"
        >
          <Plus size={16} />
          عميل جديد
        </button>
      </div>

      <form onSubmit={handleSearch} className="card flex gap-2">
        <div className="relative flex-1">
          <Search size={16} className="absolute top-1/2 -translate-y-1/2 start-3 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="ابحث بالاسم أو رقم الموبايل..."
            className="input ps-9"
          />
        </div>
        <button type="submit" className="btn-secondary">بحث</button>
      </form>

      {customers.length === 0 ? (
        <div className="card text-center py-12">
          <UserCircle size={48} className="mx-auto text-slate-300 mb-3" />
          <p className="text-slate-500">لا يوجد عملاء مسجلين</p>
        </div>
      ) : (
        <div className="card !p-0 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="text-start px-4 py-3 font-semibold">الاسم</th>
                <th className="text-start px-4 py-3 font-semibold">الموبايل</th>
                <th className="text-end px-4 py-3 font-semibold">إجمالي المشتريات</th>
                <th className="text-start px-4 py-3 font-semibold">تاريخ التسجيل</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {customers.map(c => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center font-bold">
                        {(c.name ?? '?').charAt(0)}
                      </div>
                      <span className="font-medium">{c.name ?? '(بدون اسم)'}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {c.phone ? (
                      <a href={`tel:${c.phone}`} className="flex items-center gap-1 text-brand-600 hover:underline">
                        <Phone size={12} />
                        {c.phone}
                      </a>
                    ) : (
                      <span className="text-slate-400">-</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-end font-bold">{formatEGP(c.total_purchases)}</td>
                  <td className="px-4 py-3 text-slate-600">{formatDate(c.created_at)}</td>
                  <td className="px-4 py-3 text-end">
                    <Link href={`/customers/${c.id}`} className="btn-ghost p-1.5 inline-flex">
                      <Eye size={14} />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {creating && (
        <CreateCustomerDialog
          isPending={isPending}
          error={error}
          onClose={() => { setCreating(false); setError(null); }}
          onSave={(data) => {
            startTransition(async () => {
              const result = await createCustomer(data);
              if (result.error) {
                setError(result.error);
              } else {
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

function CreateCustomerDialog({
  isPending, error, onClose, onSave,
}: {
  isPending: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (data: any) => void;
}) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md" onClick={e => e.stopPropagation()}>
        <div className="p-6 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-xl font-bold">عميل جديد</h2>
          <button onClick={onClose} className="btn-ghost p-2">✕</button>
        </div>
        <form
          onSubmit={e => { e.preventDefault(); onSave({ name, phone: phone || undefined, notes: notes || undefined }); }}
          className="p-6 space-y-4"
        >
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">الاسم *</label>
            <input value={name} onChange={e => setName(e.target.value)} required className="input" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">الموبايل</label>
            <input type="tel" value={phone} onChange={e => setPhone(e.target.value)} className="input" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">ملاحظات</label>
            <textarea value={notes} onChange={e => setNotes(e.target.value)} className="input min-h-[60px]" />
          </div>
          {error && (
            <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">{error}</div>
          )}
          <div className="flex gap-2 justify-end">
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