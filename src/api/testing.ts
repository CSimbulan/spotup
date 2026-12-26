// Helpers for API tests: the real API on a throwaway Postgres that lives in memory.
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { app } from "./app";
import * as schema from "./db/schema";
import type { Settings } from "./settings";

export const APP_URL = "http://localhost:5173";

export async function createTestApi(overrides: Partial<Settings> = {}) {
  const database = await PGlite.create();
  const db = drizzle(database, { schema });
  await migrate(db, { migrationsFolder: "drizzle" });
  const settings: Settings = {
    appUrl: APP_URL,
    authSecret: "only-for-tests-0123456789-abcdefghij",
    google: null,
    email: null,
    devTools: true,
    ...overrides,
  };
  const services = { db, settings, waitUntil: () => {} };
  return {
    db,
    close: () => database.close(),
    /** Calls the API as a browser on the site would. */
    async call(path: string, options: { body?: unknown; cookie?: string; ip?: string } = {}) {
      const { body, cookie, ip } = options;
      const headers = new Headers({ origin: APP_URL });
      if (cookie) headers.set("cookie", cookie);
      if (ip) headers.set("cf-connecting-ip", ip);
      if (body !== undefined) headers.set("content-type", "application/json");
      const request = new Request(`${APP_URL}/api${path}`, {
        method: body === undefined ? "GET" : "POST",
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      return app.fetch(request, services);
    },
  };
}
