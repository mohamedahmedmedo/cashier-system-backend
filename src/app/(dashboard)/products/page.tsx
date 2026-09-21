import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { listProducts, listCategories } from '@/app/actions/products';
import { ProductsView } from '@/components/products/ProductsView';

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; category?: string; low?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const params = await searchParams;
  const [{ products }, categories] = await Promise.all([
    listProducts({
      search: params.search,
      category_id: params.category,
      pageSize: 100,
    }),
    listCategories(),
  ]);

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <ProductsView
        products={products}
        categories={categories}
        canEdit={user.role === 'admin' || user.role === 'super_admin'}
        initialSearch={params.search ?? ''}
      />
    </div>
  );
}