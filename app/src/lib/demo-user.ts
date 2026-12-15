/**
 * Visitor mode: a demo account anyone can open from the login page
 * (/auth/visiteur). It belongs to two groups with outings and votes; the
 * database refuses its writes (supabase/migrations/009_visitor_mode.sql).
 * Keep the id and email in sync with that migration.
 * Safe to import from client components; server helpers are in ./demo.
 */
export const DEMO_USER_ID = "0d3e0000-0000-4000-8000-00000000d3e0";
export const DEMO_EMAIL = "visiteur@lyonnight.example";

export function isDemoUser(user: { id: string } | null | undefined): boolean {
  return user?.id === DEMO_USER_ID;
}
