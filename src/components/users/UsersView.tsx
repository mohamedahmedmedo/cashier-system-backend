'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, User, Edit, Power, MessageCircle, KeyRound } from 'lucide-react';
import { createUser, updateUser, setUserPin, linkTelegramChat } from '@/app/actions/users';
import { formatDate, formatTime } from '@/lib/utils';

interface User {
  id: string;
  username: string;
  full_name: string;
  phone: string | null;
  role: 'super_admin' | 'admin' | 'cashier' | 'viewer';
  is_active: boolean;
  base_salary: number;
  commission_rate: number;
  telegram_chat_id: string | null;
  last_login_at: string | null;
  created_at: string;
}

export function UsersView({
  users,
  currentUserId,
}: {
  users: User[];
  currentUserId: string;
}) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [pinUser, setPinUser] = useState<User | null>(null);
  const [tgUser, setTgUser] = useState<User | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">الموظفون</h1>
          <p className="text-slate-600 mt-1">{users.length} موظف</p>
        </div>
        <button
          onClick={() => { setCreating(true); setError(null); }}
          className="btn-primary"
        >
          <Plus size={16} />
          موظف جديد
        </button>
      </div>

      <div className="card !p-0 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="text-start px-4 py-3 font-semibold">الموظف</th>
              <th className="text-start px-4 py-3 font-semibold">الصلاحية</th>
              <th className="text-start px-4 py-3 font-semibold">التليجرام</th>
              <th className="text-start px-4 py-3 font-semibold">آخر دخول</th>
              <th className="text-center px-4 py-3 font-semibold">الحالة</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {users.map(u => (
              <tr key={u.id} className="hover:bg-slate-50">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center font-bold">
                      {u.full_name.charAt(0)}
                    </div>
                    <div>
                      <div className="font-medium">{u.full_name}</div>
                      <div className="text-xs text-slate-500">@{u.username}</div>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <RoleBadge role={u.role} />
                </td>
                <td className="px-4 py-3">
                  {u.telegram_chat_id ? (
                    <span className="badge-success">مربوط ✓</span>
                  ) : (
                    <span className="text-slate-400 text-xs">غير مربوط</span>
                  )}
                </td>
                <td className="px-4 py-3 text-slate-600">
                  {u.last_login_at ? formatTime(u.last_login_at) : '-'}
                </td>
                <td className="px-4 py-3 text-center">
                  {u.is_active ? (
                    <span className="badge-success">نشط</span>
                  ) : (
                    <span className="badge-danger">معطل</span>
                  )}
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-1 justify-end">
                    <button
                      onClick={() => setTgUser(u)}
                      className="btn-ghost p-1.5"
                      title="ربط تليجرام"
                    >
                      <MessageCircle size={16} />
                    </button>
                    <button
                      onClick={() => setPinUser(u)}
                      className="btn-ghost p-1.5"
                      title="تعيين PIN"
                    >
                      <KeyRound size={16} />
                    </button>
                    <button
                      onClick={() => { setEditing(u); setError(null); }}
                      className="btn-ghost p-1.5"
                      title="تعديل"
                    >
                      <Edit size={16} />
                    </button>
                    {u.id !== currentUserId && (
                      <button
                        onClick={() => {
                          if (!confirm(u.is_active ? 'تعطيل المستخدم؟' : 'تفعيل المستخدم؟')) return;
                          startTransition(async () => {
                            await updateUser(u.id, { is_active: !u.is_active });
                            router.refresh();
                          });
                        }}
                        className="btn-ghost p-1.5"
                        title={u.is_active ? 'تعطيل' : 'تفعيل'}
                      >
                        <Power size={16} />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {creating && (
        <UserFormDialog
          user={null}
          isPending={isPending}
          error={error}
          onClose={() => { setCreating(false); setError(null); }}
          onSave={(data) => {
            startTransition(async () => {
              const result = await createUser(data);
              if (result.error) setError(result.error);
              else {
                setCreating(false);
                router.refresh();
              }
            });
          }}
        />
      )}

      {editing && (
        <UserFormDialog
          user={editing}
          isPending={isPending}
          error={error}
          onClose={() => { setEditing(null); setError(null); }}
          onSave={(data) => {
            startTransition(async () => {
              const result = await updateUser(editing.id, data);
              if (result.error) setError(result.error);
              else {
                setEditing(null);
                router.refresh();
              }
            });
          }}
        />
      )}

      {pinUser && (
        <PinDialog
          user={pinUser}
          isPending={isPending}
          onClose={() => setPinUser(null)}
          onSave={(pin) => {
            startTransition(async () => {
              const result = await setUserPin(pinUser.id, pin);
              if (result.error) alert(result.error);
              else setPinUser(null);
            });
          }}
        />
      )}

      {tgUser && (
        <TelegramDialog
          user={tgUser}
          isPending={isPending}
          onClose={() => setTgUser(null)}
          onSave={(chatId) => {
            startTransition(async () => {
              const result = await linkTelegramChat(tgUser.id, chatId);
              if (result.error) alert(result.error);
              else {
                setTgUser(null);
                router.refresh();
              }
            });
          }}
        />
      )}
    </div>
  );
}

function RoleBadge({ role }: { role: User['role'] }) {
  const map = {
    super_admin: { label: 'مدير عام', class: 'badge-danger' },
    admin: { label: 'مدير', class: 'badge-warning' },
    cashier: { label: 'كاشير', class: 'badge-info' },
    viewer: { label: 'مراقب', class: 'badge-neutral' },
  };
  const r = map[role];
  return <span className={r.class}>{r.label}</span>;
}

function UserFormDialog({
  user,
  isPending,
  error,
  onClose,
  onSave,
}: {
  user: User | null;
  isPending: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (data: any) => void;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState(user?.username ?? '');
  const [fullName, setFullName] = useState(user?.full_name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [role, setRole] = useState<User['role']>(user?.role ?? 'cashier');
  const [baseSalary, setBaseSalary] = useState(user?.base_salary?.toString() ?? '0');
  const [commissionRate, setCommissionRate] = useState(user?.commission_rate?.toString() ?? '0');

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (user) {
      onSave({
        full_name: fullName,
        phone: phone || null,
        role,
        base_salary: parseFloat(baseSalary) || 0,
        commission_rate: parseFloat(commissionRate) || 0,
      });
    } else {
      onSave({
        email,
        password,
        username,
        full_name: fullName,
        phone: phone || undefined,
        role,
        base_salary: parseFloat(baseSalary) || 0,
        commission_rate: parseFloat(commissionRate) || 0,
      });
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-auto" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg my-8" onClick={e => e.stopPropagation()}>
        <div className="p-6 border-b border-slate-200">
          <h2 className="text-xl font-bold">
            {user ? `تعديل: ${user.full_name}` : 'موظف جديد'}
          </h2>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {!user && (
            <>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">الإيميل *</label>
                <input
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  required
                  className="input"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  كلمة المرور * <span className="text-xs text-slate-500">(8 حروف على الأقل)</span>
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  required
                  minLength={8}
                  className="input"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">اسم المستخدم *</label>
                <input
                  value={username}
                  onChange={e => setUsername(e.target.value)}
                  required
                  pattern="[a-zA-Z0-9_]+"
                  className="input"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">الاسم الكامل *</label>
            <input
              value={fullName}
              onChange={e => setFullName(e.target.value)}
              required
              className="input"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">الموبايل</label>
            <input
              type="tel"
              value={phone}
              onChange={e => setPhone(e.target.value)}
              className="input"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">الصلاحية *</label>
            <select
              value={role}
              onChange={e => setRole(e.target.value as User['role'])}
              className="input"
            >
              <option value="cashier">كاشير</option>
              <option value="admin">مدير</option>
              <option value="super_admin">مدير عام</option>
              <option value="viewer">مراقب (قراءة فقط)</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">المرتب الأساسي</label>
              <input
                type="number"
                value={baseSalary}
                onChange={e => setBaseSalary(e.target.value)}
                className="input"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">نسبة العمولة %</label>
              <input
                type="number"
                step="0.1"
                value={commissionRate}
                onChange={e => setCommissionRate(e.target.value)}
                className="input"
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

function PinDialog({
  user,
  isPending,
  onClose,
  onSave,
}: {
  user: User;
  isPending: boolean;
  onClose: () => void;
  onSave: (pin: string) => void;
}) {
  const [pin, setPin] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm" onClick={e => e.stopPropagation()}>
        <div className="p-6 border-b border-slate-200">
          <h2 className="text-xl font-bold">تعيين PIN لـ {user.full_name}</h2>
          <p className="text-sm text-slate-600 mt-1">
            PIN سريع (4-6 أرقام) لتسجيل الدخول السريع
          </p>
        </div>
        <form
          onSubmit={e => {
            e.preventDefault();
            if (pin !== pinConfirm) {
              alert('PIN غير متطابق');
              return;
            }
            onSave(pin);
          }}
          className="p-6 space-y-4"
        >
          <input
            type="password"
            inputMode="numeric"
            pattern="\d{4,6}"
            maxLength={6}
            value={pin}
            onChange={e => setPin(e.target.value.replace(/\D/g, ''))}
            className="input text-center text-2xl font-bold tracking-widest"
            placeholder="••••"
            required
          />
          <input
            type="password"
            inputMode="numeric"
            maxLength={6}
            value={pinConfirm}
            onChange={e => setPinConfirm(e.target.value.replace(/\D/g, ''))}
            className="input text-center text-2xl font-bold tracking-widest"
            placeholder="تأكيد"
            required
          />
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={onClose} className="btn-secondary">إلغاء</button>
            <button type="submit" disabled={isPending || pin.length < 4} className="btn-primary">
              حفظ
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function TelegramDialog({
  user,
  isPending,
  onClose,
  onSave,
}: {
  user: User;
  isPending: boolean;
  onClose: () => void;
  onSave: (chatId: string) => void;
}) {
  const [chatId, setChatId] = useState(user.telegram_chat_id ?? '');

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md" onClick={e => e.stopPropagation()}>
        <div className="p-6 border-b border-slate-200">
          <h2 className="text-xl font-bold">ربط تليجرام لـ {user.full_name}</h2>
        </div>
        <div className="p-6 space-y-4">
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-sm text-blue-900">
            <p className="font-semibold mb-1">خطوات الربط:</p>
            <ol className="list-decimal list-inside space-y-1 text-xs">
              <li>افتح البوت في تليجرام</li>
              <li>اضغط /start</li>
              <li>البوت هيبعتلك رسالة، فيها chat_id</li>
              <li>انسخ الـ chat_id والصقه هنا</li>
            </ol>
          </div>
          <input
            value={chatId}
            onChange={e => setChatId(e.target.value)}
            className="input font-mono"
            placeholder="123456789"
          />
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={onClose} className="btn-secondary">إلغاء</button>
            <button
              type="button"
              onClick={() => onSave(chatId)}
              disabled={!chatId || isPending}
              className="btn-primary"
            >
              حفظ
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}