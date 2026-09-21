import Link from 'next/link';
import { Home } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="text-center max-w-md">
        <div className="text-7xl font-bold text-brand-600 mb-2">404</div>
        <h1 className="text-2xl font-bold text-slate-900 mb-2">
          الصفحة غير موجودة
        </h1>
        <p className="text-slate-600 mb-6">
          الصفحة اللي بتدور عليها مش موجودة أو اتنقلت.
        </p>
        <Link
          href="/"
          className="inline-flex items-center gap-2 px-6 py-3 bg-brand-600 text-white rounded-xl hover:bg-brand-700 transition-colors"
        >
          <Home size={18} />
          الصفحة الرئيسية
        </Link>
      </div>
    </div>
  );
}
