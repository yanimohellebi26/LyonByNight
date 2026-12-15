import { afterEach, describe, expect, it, vi } from "vitest";
import { DEMO_READ_ONLY_MESSAGE, DEMO_USER_ID, demoReadOnlyResponse, isDemoUser } from "./demo";
import { showVisitorRefusal } from "./visitor-refusal";

describe("visitor mode", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("recognises only the demo account", () => {
    expect(isDemoUser({ id: DEMO_USER_ID })).toBe(true);
    expect(isDemoUser({ id: "someone-else" })).toBe(false);
    expect(isDemoUser(null)).toBe(false);
  });

  it("refuses writes with a 403 the client can read", async () => {
    const res = demoReadOnlyResponse();
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ success: false, error: DEMO_READ_ONLY_MESSAGE, visitor: true });
  });

  it("tells the visitor why, and only for that refusal", async () => {
    const alert = vi.fn();
    vi.stubGlobal("window", { alert });

    expect(await showVisitorRefusal(demoReadOnlyResponse())).toBe(true);
    expect(alert).toHaveBeenCalledWith(DEMO_READ_ONLY_MESSAGE);

    const forbidden = new Response(JSON.stringify({ success: false, error: "Not a member" }), { status: 403 });
    expect(await showVisitorRefusal(forbidden)).toBe(false);
    expect(await showVisitorRefusal(new Response("{}", { status: 200 }))).toBe(false);
    expect(alert).toHaveBeenCalledTimes(1);
  });
});
