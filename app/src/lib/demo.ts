import { NextResponse } from "next/server";

export { DEMO_EMAIL, DEMO_USER_ID, isDemoUser } from "./demo-user";

export const DEMO_READ_ONLY_MESSAGE =
  "Mode visiteur : ce compte de démonstration est en lecture seule. Créez un compte pour former vos propres groupes.";

/** The write routes answer this before touching the database. */
export function demoReadOnlyResponse() {
  return NextResponse.json(
    { success: false, error: DEMO_READ_ONLY_MESSAGE, visitor: true },
    { status: 403 }
  );
}
