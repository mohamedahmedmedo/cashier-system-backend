import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getCurrentUser } from '@/lib/auth';
import { Calendar, DollarSign, Calculator, Users } from 'lucide-react';

export default async function HrHomePage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const isAdmin = user.role === 'admin' || user.role === 'super_admin';

  const cards = [
    {
      href: '/hr/attendance',
      icon: <Calendar size={28} />,
      title: 'الحضور والانصراف',
      description: 'سجل الحضور، التأخير، الغياب، الشيفتات',
      color: 'bg-blue-600',
    },
    {
      href: '/hr/loans',
      icon: <DollarSign size={28} />,
      title: 'السلف',
      description: 'طلب سلفة، موافقة، خصم شهري',
      color: 'bg-amber-600',
    },
    {
      href: '/hr/payrolls',
      icon: <Calculator size={28} />,
      title: 'المرتبات',
      description: 'كشف حساب شهري، راتب أساسي + عمولة - خصومات',
      color: 'bg-green-600',
    },
  ];

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-slate-900">الموارد البشرية</h1>
        <p className="text-slate-600 mt-1">
          إدارة الحضور، السلف، المرتبات
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {cards.map(c => (
          <Link
            key={c.href}
            href={c.href}
            className="card hover:border-brand-500 hover:shadow-lg transition-all group"
          >
            <div className="flex items-start gap-4">
              <div className={`w-14 h-14 rounded-xl ${c.color} text-white flex items-center justify-center group-hover:scale-110 transition-transform`}>
                {c.icon}
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">{c.title}</h3>
                <p className="text-sm text-slate-600 mt-1">{c.description}</p>
              </div>
            </div>
          </Link>
        ))}
      </div>

      {!isAdmin && (
        <div className="card bg-blue-50 border-blue-200">
          <p className="text-sm text-blue-900">
            💡 أنت تشاهد بياناتك بس. لو محتاج تعدل حاجة، تواصل مع الأدمن.
          </p>
        </div>
      )}
    </div>
  );
}