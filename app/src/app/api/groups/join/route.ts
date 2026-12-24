import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { z } from "zod/v4";
import { demoReadOnlyResponse, isDemoUser } from "@/lib/demo";

const JoinSchema = z.object({
  invite_code: z.string().min(1).max(20),
});

// POST /api/groups/join — join a group via invite code
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  if (isDemoUser(user)) {
    return demoReadOnlyResponse();
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, error: "Invalid JSON" },
      { status: 400 }
    );
  }

  const parsed = JoinSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: "Invalid invite code" },
      { status: 400 }
    );
  }

  // The database looks the code up and adds the person: a private group is not readable before joining.
  const { data, error } = await supabase.rpc("rejoindre_groupe", { p_code: parsed.data.invite_code });
  if (error) {
    console.error("[POST /api/groups/join]", error.message);
    return NextResponse.json({ success: false, error: "Could not join the group" }, { status: 500 });
  }

  const found = (data as { id: string; nom: string; emoji: string; deja_membre: boolean }[] | null)?.[0];
  if (!found) {
    return NextResponse.json({ success: false, error: "Invalid invite code" }, { status: 404 });
  }

  const { deja_membre, ...group } = found;
  return NextResponse.json(
    { success: true, data: group, already_member: deja_membre },
    { status: deja_membre ? 200 : 201 }
  );
}
