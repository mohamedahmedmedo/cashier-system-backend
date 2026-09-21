/**
 * Mapped type that converts array-typed fields to single objects.
 * Matches the runtime behavior of normalizeJoinedFields.
 */
type UnwrapJoined<T> = {
  [K in keyof T]: T[K] extends Array<infer U> ? U : T[K];
};

const DEFAULT_JOINED_FIELDS = [
  'user',
  'customer',
  'product',
  'category',
  'sale',
  'original',
  'approved_by_user',
  'approved_by',
  'created_by',
];

/**
 * Normalize Supabase joined fields from array form to single object form.
 *
 * Supabase's generated TypeScript types often type foreign-key joins as arrays,
 * even for many-to-one relations. At runtime, the API correctly returns a
 * single object for many-to-one joins, but the types don't match. This helper
 * bridges that gap by transforming joined fields to single objects at both
 * runtime AND compile time.
 *
 * @example
 *   const { data } = await supabase.from('orders').select('*, user:users(...)');
 *   return normalizeJoinedFields(data);  // typed as { user: object }[] not { user: object[] }[]
 */
export function normalizeJoinedFields<T extends Record<string, any>>(
  data: T[] | null | undefined,
  fields: string[] = DEFAULT_JOINED_FIELDS,
): UnwrapJoined<T>[] {
  if (!data) return [];
  return data.map((row) => {
    const out: any = { ...row };
    for (const f of fields) {
      if (Array.isArray(out[f])) {
        out[f] = out[f].length > 0 ? out[f][0] : null;
      }
    }
    return out;
  }) as UnwrapJoined<T>[];
}

/**
 * Same as normalizeJoinedFields but for a single row (e.g., after .maybeSingle()).
 */
export function normalizeJoinedFieldsSingle<T extends Record<string, any>>(
  data: T | null | undefined,
  fields: string[] = DEFAULT_JOINED_FIELDS,
): UnwrapJoined<T> | null {
  if (!data) return null;
  const out: any = { ...data };
  for (const f of fields) {
    if (Array.isArray(out[f])) {
      out[f] = out[f].length > 0 ? out[f][0] : null;
    }
  }
  return out as UnwrapJoined<T>;
}