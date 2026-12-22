import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { sql } from "@/lib/db";
import { syncRegistrations } from "@/lib/sync";

const CSV = `Timestamp,Email Address,Name,Email,USN,Contact Number,Which course are you studying,Semester,"If you have a project to finish, what agent do you use to make it"
10/01/2027 09:00:00,dekisugi@example.com,Hidetoshi Dekisugi,dekisugi@example.com,1XX25CS009,9000000009,CSE,1,None`;

describe.skipIf(!process.env.TEST_DATABASE_URL)("reading a link-shared sheet", () => {
  beforeAll(async () => {
    if (!/(127\.0\.0\.1|localhost).*test/.test(process.env.DATABASE_URL!)) throw new Error("Tests erase data, so TEST_DATABASE_URL must be a local database with “test” in its name.");
  });
  beforeEach(async () => {
    await sql`truncate users, sync_runs restart identity cascade`;
    vi.stubEnv("GOOGLE_SERVICE_ACCOUNT_JSON", ""); vi.stubEnv("REGISTRATION_SHEET_ID", "sheet-123");
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
  afterAll(() => sql.end());

  it("imports it as CSV without a Google account", async () => {
    const get = vi.fn(async () => new Response(CSV, { headers: { "content-type": "text/csv; charset=utf-8" } }));
    vi.stubGlobal("fetch", get);
    expect(await syncRegistrations("sheet")).toMatchObject({ added: 1 });
    expect(String((get.mock.calls[0] as unknown[])[0])).toBe("https://docs.google.com/spreadsheets/d/sheet-123/export?format=csv");
    expect((await sql`select name, phone from users where email = 'dekisugi@example.com'`)[0]).toEqual({ name: "Hidetoshi Dekisugi", phone: "9000000009" });
  });
  it("explains how to share a private sheet", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>Sign in</html>", { headers: { "content-type": "text/html" } })));
    await expect(syncRegistrations("sheet")).rejects.toThrow(/Anyone with the link/);
    expect(await sql`select 1 from users`).toHaveLength(0);
  });
});
