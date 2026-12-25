// Browser-only deduplication for components mounted together. Do not persist
// identities, cache settled responses, or share an abort signal across callers.
export type CurrentMember = { id: string; email: string; fullName: string; isAdmin?: boolean };
let pending: Promise<CurrentMember | null> | undefined;

export function getCurrentMember(): Promise<CurrentMember | null> {
  if (pending) return pending;
  pending = fetch("/api/auth/me", { cache: "no-store" })
    .then(async response => response.ok ? (await response.json()).user ?? null : null)
    .finally(() => { pending = undefined; });
  return pending;
}
