/**
 * Normalize Supabase joined fields from array form to single object form.
 *
 * Supabase's generated TypeScript types often type foreign-key joins as arrays,
 * even for many-to-one relations. At runtime, the API correctly returns a
 * single object for many-to-one joins, but the types may not match. This
 * helper bridges that gap by ensuring joined fields are always single objects.
 *
 * @example
 *   const { data } = await supabase.from('orders').select('*, user:users(...)');
 *   return normalizeJoinedFields(data);
 */
export function normalizeJoinedFields<
  T extends Record<string, any>,
>(
  data: T[] | null | undefined,
  fields: string[] = [
    'user',
    'customer',
    'product',
    'category',
    'sale',
    'original',
    'approved_by_user',
    'approved_by',
    'created_by',
  ],
): T[] {
  if (!data) return [];
  return data.map((row) => {
    const out: any = { ...row };
    for (const f of fields) {
      if (Array.isArray(out[f])) {
        out[f] = out[f].length > 0 ? out[f][0] : null;
      }
    }
    return out as T;
  });
}

/**
 * Same as normalizeJoinedFields but for a single row (e.g., after .maybeSingle()).
 */
export function normalizeJoinedFieldsSingle<
  T extends Record<string, any>,
>(
  data: T | null | undefined,
  fields: string[] = [
    'user',
    'customer',
    'product',
    'category',
    'sale',
    'original',
    'approved_by_user',
    'approved_by',
    'created_by',
  ],
): T | null {
  if (!data) return null;
  const out: any = { ...data };
  for (const f of fields) {
    if (Array.isArray(out[f])) {
      out[f] = out[f].length > 0 ? out[f][0] : null;
    }
  }
  return out as T;
}