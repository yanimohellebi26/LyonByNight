import { NextResponse, type NextRequest } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { parisToday } from "@/lib/calendar/paris"
import { getStore } from "@/lib/sorties/store"

export const dynamic = "force-dynamic"

/**
 * Called twice a day by Vercel Cron (vercel.json). A free Supabase project is
 * paused after a week without database activity; this read keeps it awake so
 * the public demo still works when someone opens it. The same call deletes
 * the outings whose date passed 30 days ago.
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
  const { error } = await supabase.from("evenements").select("id", { count: "exact", head: true })
  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 502 })
  }

  let purged: number
  try {
    purged = await getStore().purge(parisToday())
  } catch (err) {
    // Reported as a failure: the pages promise this deletion.
    console.error("[keepalive] purge:", err)
    return NextResponse.json({ ok: false, error: "purge failed" }, { status: 502 })
  }
  return NextResponse.json({ ok: true, purged, at: new Date().toISOString() })
}
