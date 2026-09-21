'use client';

import { use, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, LogIn } from 'lucide-react';
import { loginAction } from '@/app/actions/auth';

interface Props {
  searchParams: Promise<{ redirect?: string; error?: string }>;
}

export function LoginForm({ searchParams }: Props) {
  const params = use(searchParams);
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(params.error || null);

  async function handleSubmit(formData: FormData) {
    setError(null);
    startTransition(async () => {
      const result = await loginAction(formData);
      if (result?.error) {
        setError(result.error);
        return;
      }
      router.push(params.redirect || '/pos');
      router.refresh();
    });
  }

  return (
    <div className="card shadow-xl">
      <form action={handleSubmit} className="space-y-4">
        <div aria-hidden="true" className="hidden">
          <label htmlFor="website">لا تملا هذا الحقل</label>
          <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
        </div>

        <div>
          <label htmlFor="email" className="block text-sm font-medium text-slate-700 mb-1">
            اسم المستخدم أو الإيميل
          </label>
          <input
            id="email"
            name="email"
            type="text"
            required
            autoComplete="username"
            autoFocus
            className="input"
            placeholder="admin"
            disabled={isPending}
          />
        </div>

        <div>
          <label htmlFor="password" className="block text-sm font-medium text-slate-700 mb-1">
            كلمة المرور
          </label>
          <div className="relative">
            <input
              id="password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              required
              autoComplete="current-password"
              className="input pe-10"
              placeholder="••••••••"
              disabled={isPending}
            />
            <button
              type="button"
              onClick={() => setShowPassword(s => !s)}
              className="absolute inset-y-0 start-0 flex items-center px-3 text-slate-400 hover:text-slate-600"
              tabIndex={-1}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={isPending}
          className="btn-primary w-full"
        >
          {isPending ? (
            <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
          ) : (
            <LogIn size={18} />
          )}
          {isPending ? 'جاري الدخول...' : 'دخول'}
        </button>
      </form>

      <div className="mt-6 pt-6 border-t border-slate-200 text-center text-xs text-slate-500">
        نسيت كلمة المرور؟ تواصل مع الأدمن
      </div>
    </div>
  );
}