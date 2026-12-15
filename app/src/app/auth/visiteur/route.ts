import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { DEMO_EMAIL, DEMO_USER_ID } from "@/lib/demo";

export const dynamic = "force-dynamic";

const LOCALES = ["fr", "en"] as const;

/**
 * Opens the read-only demo account and lands on its groups.
 * The password lives only in the server environment (DEMO_USER_PASSWORD).
 * If the stored one differs (fresh database, rotated secret), the service
 * role sets it again and the sign-in is retried once.
 */
export async function GET(request: NextRequest) {
  const { origin, searchParams } = new URL(request.url);
  const asked = searchParams.get("locale");
  const locale = LOCALES.find((l) => l === asked) ?? "fr";
  const password = process.env.DEMO_USER_PASSWORD;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  const failure = NextResponse.redirect(`${origin}/${locale}/login?error=visitor`);
  if (!password || !url || !anonKey) {
    return failure;
  }

  const response = NextResponse.redirect(`${origin}/${locale}/groupes`);
  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  const signIn = () => supabase.auth.signInWithPassword({ email: DEMO_EMAIL, password });

  let { error } = await signIn();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (error && serviceKey) {
    const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
    const { error: resetError } = await admin.auth.admin.updateUserById(DEMO_USER_ID, { password });
    if (!resetError) {
      ({ error } = await signIn());
    }
  }

  return error ? failure : response;
}
