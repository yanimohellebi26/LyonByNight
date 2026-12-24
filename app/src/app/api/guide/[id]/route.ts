import { NextResponse, type NextRequest } from "next/server";
import { getLieu } from "@/lib/data/guide";

/** GET /api/guide/<id or slug>: the whole record of one place. */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const lieu = getLieu((await params).id);
  return lieu
    ? NextResponse.json({ success: true, data: lieu })
    : NextResponse.json({ success: false, error: "Not found" }, { status: 404 });
}
