import { getAuthTables } from "better-auth/db";
import { emailOTP } from "better-auth/plugins/email-otp";
import { getTableColumns } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { accounts, rateLimits, sessions, users, verifications } from "./db/schema";
import { outbox } from "./email";
import { createTestApi } from "./testing";

type TestApi = Awaited<ReturnType<typeof createTestApi>>;

const codeFor = (email: string) =>
  /\b\d{6}\b/.exec(outbox.findLast((e) => e.to === email)?.text ?? "")![0];
const wrong = (code: string) => (code === "000000" ? "111111" : "000000");
const sendCode = (api: TestApi, email: string, ip?: string) =>
  api.call("/auth/email-otp/send-verification-otp", { body: { email, type: "sign-in" }, ip });
const signIn = (api: TestApi, email: string, otp: string) =>
  api.call("/auth/sign-in/email-otp", { body: { email, otp } });
const cookieFrom = (res: Response) =>
  res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");

describe("sign-in tables", () => {
  it("have every column Better Auth uses", () => {
    const needed = getAuthTables({
      plugins: [emailOTP({ sendVerificationOTP: async () => {} })],
      rateLimit: { storage: "database" },
    });
    const ours = {
      user: users,
      session: sessions,
      account: accounts,
      verification: verifications,
      rateLimit: rateLimits,
    };
    expect(Object.keys(needed).sort()).toEqual(Object.keys(ours).sort());
    for (const [name, table] of Object.entries(ours)) {
      const columns = Object.keys(getTableColumns(table)).sort();
      expect(columns).toEqual(["id", ...Object.keys(needed[name]!.fields)].sort());
    }
  });
});

describe("signing in with an emailed code", () => {
  let api: TestApi;
  beforeAll(async () => {
    api = await createTestApi();
  });
  afterAll(() => api.close());

  it("creates the account and opens a session", async () => {
    expect((await sendCode(api, "ann@example.com")).status).toBe(200);
    const res = await signIn(api, "ann@example.com", codeFor("ann@example.com"));
    expect(res.status).toBe(200);
    const me = await api.call("/me", { cookie: cookieFrom(res) });
    expect(await me.json()).toMatchObject({ email: "ann@example.com" });
  });

  it("refuses a wrong code, and a code that was already used", async () => {
    await sendCode(api, "bob@example.com");
    const code = codeFor("bob@example.com");
    expect((await signIn(api, "bob@example.com", wrong(code))).status).toBe(400);
    expect((await signIn(api, "bob@example.com", code)).status).toBe(200);
    expect((await signIn(api, "bob@example.com", code)).status).toBe(400);
  });

  it("refuses someone else's code", async () => {
    await sendCode(api, "cat@example.com");
    await sendCode(api, "dan@example.com");
    const cats = codeFor("cat@example.com");
    if (cats === codeFor("dan@example.com")) return;
    expect((await signIn(api, "dan@example.com", cats)).status).toBe(400);
  });

  it("stops accepting the code after too many wrong tries", async () => {
    await sendCode(api, "eve@example.com");
    const code = codeFor("eve@example.com");
    for (let i = 0; i < 6; i++) await signIn(api, "eve@example.com", wrong(code));
    expect((await signIn(api, "eve@example.com", code)).ok).toBe(false);
  });

  it("never stores the code itself", async () => {
    await sendCode(api, "fay@example.com");
    const stored = await api.db.select().from(verifications);
    expect(stored.length).toBeGreaterThan(0);
    expect(JSON.stringify(stored)).not.toContain(codeFor("fay@example.com"));
  });

  it("ends the session on sign out", async () => {
    await sendCode(api, "gus@example.com");
    const cookie = cookieFrom(await signIn(api, "gus@example.com", codeFor("gus@example.com")));
    expect((await api.call("/me", { cookie })).status).toBe(200);
    expect((await api.call("/auth/sign-out", { body: {}, cookie })).status).toBe(200);
    expect((await api.call("/me", { cookie })).status).toBe(401);
  });
});

describe("limits on the live site", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("lets each visitor ask for only a few codes a minute", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("{}", { status: 201 })),
    );
    const api = await createTestApi({
      devTools: false,
      email: { apiKey: "test", from: "SpotUp <hello@example.com>" },
    });
    const statuses = [];
    for (let i = 0; i < 4; i++)
      statuses.push((await sendCode(api, `h${i}@example.com`, "203.0.113.1")).status);
    expect(statuses).toEqual([200, 200, 200, 429]);
    expect((await sendCode(api, "ivy@example.com", "203.0.113.2")).status).toBe(200);
    await api.close();
  });
});
