export const metadata = {
  title: 'أوفلاين - نظام الكاشير',
};

export default function OfflinePage() {
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="text-center max-w-md">
        <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-amber-100 text-amber-600 mb-4 text-3xl">
          📡
        </div>
        <h1 className="text-2xl font-bold text-slate-900 mb-2">
          أنت أوفلاين
        </h1>
        <p className="text-slate-600 mb-6">
          مش قادر نتصل بالسيرفر دلوقتي. لو عندك عمليات معلقة، هتترفع تلقائياً
          لما النت يرجع.
        </p>
        <div className="bg-white rounded-lg p-4 text-sm text-slate-600 space-y-2">
          <p>✓ شفتك الحالي محفوظ محلياً</p>
          <p>✓ كل عملية بتاخد رقم فريد للسلامة</p>
          <p>✓ المزامنة هتبدأ تلقائياً عند عودة النت</p>
        </div>
        <button
          onClick={() => location.reload()}
          className="btn-primary mt-6"
        >
          حاول تاني
        </button>
      </div>
    </div>
  );
}