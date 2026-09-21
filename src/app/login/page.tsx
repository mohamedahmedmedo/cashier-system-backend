import { LoginForm } from '@/components/auth/LoginForm';

export const metadata = {
  title: 'تسجيل الدخول - نظام الكاشير',
};

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string; error?: string }>;
}) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-brand-50 via-white to-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-brand-600 text-white text-2xl font-bold mb-4">
            ك
          </div>
          <h1 className="text-3xl font-bold text-slate-900">نظام الكاشير</h1>
          <p className="text-slate-500 mt-2">نقطة بيع احترافية لمحل الملابس</p>
        </div>

        <LoginForm searchParams={searchParams} />

        <p className="text-center text-xs text-slate-400 mt-8">
          محمي بواسطة Supabase + RLS · Audit log كامل
        </p>
      </div>
    </div>
  );
}