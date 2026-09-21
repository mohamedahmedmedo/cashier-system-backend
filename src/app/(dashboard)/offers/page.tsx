import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { listOffers } from '@/app/actions/offers';
import { listCategories } from '@/app/actions/products';
import { OffersView } from '@/components/offers/OffersView';

export default async function OffersPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (user.role !== 'admin' && user.role !== 'super_admin') redirect('/pos');

  const [offers, categories] = await Promise.all([
    listOffers(true),
    listCategories(),
  ]);

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <OffersView
        offers={offers as any}
        categories={categories}
      />
    </div>
  );
}