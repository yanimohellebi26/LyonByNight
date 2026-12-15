import { NextResponse, type NextRequest } from "next/server"
import { createClient } from "@supabase/supabase-js"

export const dynamic = "force-dynamic"

/**
 * Called twice a day by Vercel Cron (vercel.json). A free Supabase project is
 * paused after a week without database activity; this read keeps it awake so
 * the public demo still works when someone opens it.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 })
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) {
    return NextResponse.json({ ok: false, error: "Supabase not configured" }, { status: 503 })
  }

  const supabase = createClient(url, key, { auth: { persistSession: false } })
  const { error } = await supabase.from("groups").select("id", { count: "exact", head: true })
  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 502 })
  }
  return NextResponse.json({ ok: true, at: new Date().toISOString() })
}
