import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { sendEmail, outbox, parseSender, signInCodeEmail } from "./email";
import { missingSettings, readSettings } from "./settings";
import { createTestApi } from "./testing";

describe("API", () => {
  let dev: Awaited<ReturnType<typeof createTestApi>>;
  let live: typeof dev;
  beforeAll(async () => {
    [dev, live] = await Promise.all([createTestApi(), createTestApi({ devTools: false })]);
  });
  afterAll(() => Promise.all([dev.close(), live.close()]));

  it("reports that the database answers", async () => {
    const res = await dev.call("/health");
    expect(await res.json()).toEqual({ ok: true, database: true });
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("asks people to sign in before showing who they are", async () => {
    expect((await dev.call("/me")).status).toBe(401);
    expect((await dev.call("/me", { cookie: "better-auth.session_token=made-up" })).status).toBe(
      401,
    );
  });

  it("only offers sign-in methods that are set up", async () => {
    expect(await (await dev.call("/config")).json()).toEqual({ google: false, emailCode: true });
    expect(await (await live.call("/config")).json()).toEqual({ google: false, emailCode: false });
  });

  it("hides the email reader on the live site", async () => {
    expect((await dev.call("/dev/last-email?to=x@example.com")).status).toBe(200);
    expect((await live.call("/dev/last-email?to=x@example.com")).status).toBe(404);
  });

  it("answers unknown addresses with JSON", async () => {
    const res = await dev.call("/nope");
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Not found" });
  });
});

describe("settings", () => {
  const site = "https://spotup.example/api/me";
  const here = "http://localhost:5173/api/me";
  const env = { APP_URL: "https://spotup.example/", BETTER_AUTH_SECRET: "secret" };

  it("names what's missing", () => {
    expect(missingSettings({})).toEqual(["APP_URL", "BETTER_AUTH_SECRET"]);
    expect(() => readSettings({ APP_URL: " " }, site)).toThrow("APP_URL, BETTER_AUTH_SECRET");
  });

  it("turns developer tools on only for a local address and a local request", () => {
    const local = { ...env, APP_URL: "http://localhost:5173", DEV_TOOLS: "true" };
    expect(readSettings(local, here).devTools).toBe(true);
    expect(readSettings(local, site).devTools).toBe(false);
    expect(readSettings({ ...env, DEV_TOOLS: "true" }, here).devTools).toBe(false);
    expect(readSettings({ ...local, DEV_TOOLS: "" }, here).devTools).toBe(false);
  });
});

describe("email", () => {
  it("reads a sender with or without a name", () => {
    expect(parseSender("SpotUp <hi@example.com>")).toEqual({
      name: "SpotUp",
      email: "hi@example.com",
    });
    expect(parseSender("hi@example.com")).toEqual({ email: "hi@example.com" });
  });

  it("fails, without printing the code, when email isn't set up", async () => {
    const print = vi.spyOn(console, "info").mockImplementation(() => {});
    const before = outbox.length;
    const message = signInCodeEmail("ann@example.com", "123456", 10);
    await expect(sendEmail(message, { email: null, devTools: false })).rejects.toThrow("set up");
    expect(print).not.toHaveBeenCalled();
    expect(outbox).toHaveLength(before);
    print.mockRestore();
  });
});
