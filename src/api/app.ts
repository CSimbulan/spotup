// The API. It runs anywhere Hono does; worker.ts connects it to Cloudflare and Postgres.
import { sql } from "drizzle-orm";
import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import { secureHeaders } from "hono/secure-headers";
import { createAuth, type AuthServices } from "./auth";
import { outbox } from "./email";

export type SignedInUser = { id: string; name: string; email: string; image: string | null };
type AppEnv = { Bindings: AuthServices; Variables: { user: SignedInUser } };

/** Lets a request through only when it comes from someone signed in. */
export const requireUser = createMiddleware<AppEnv>(async (c, next) => {
  const session = await createAuth(c.env).api.getSession({ headers: c.req.raw.headers });
  if (!session) return c.json({ error: "Sign in first" }, 401);
  const { id, name, email, image } = session.user;
  c.set("user", { id, name, email, image: image ?? null });
  await next();
});

export const app = new Hono<AppEnv>().basePath("/api");

app.use(secureHeaders());
app.use(async (c, next) => {
  await next();
  // Answers are personal or change often, so nothing in between may keep a copy.
  if (!c.res.headers.has("cache-control")) c.header("cache-control", "no-store");
});

app.all("/auth/*", (c) => createAuth(c.env).handler(c.req.raw));

export const routes = app
  /** Which ways of signing in this server offers. */
  .get("/config", (c) => {
    const { google, email, devTools } = c.env.settings;
    return c.json({ google: google !== null, emailCode: email !== null || devTools });
  })
  .get("/health", async (c) => {
    try {
      await c.env.db.execute(sql`select 1`);
      return c.json({ ok: true, database: true });
    } catch (err) {
      console.error("Health check couldn't reach the database", err);
      return c.json({ ok: false, database: false }, 503);
    }
  })
  .get("/me", requireUser, (c) => c.json(c.get("user")))
  /** The newest email to someone, for tests and local sign-in. Doesn't exist on the live site. */
  .get("/dev/last-email", (c) => {
    if (!c.env.settings.devTools) return c.json({ error: "Not found" }, 404);
    const email = outbox.findLast((e) => e.to === c.req.query("to"));
    return email ? c.json({ subject: email.subject, text: email.text }) : c.json(null);
  });

app.notFound((c) => c.json({ error: "Not found" }, 404));
app.onError((err, c) => {
  console.error(err);
  return c.json({ error: "Something went wrong" }, 500);
});

/** Lets the app call the API with full type checking (hono/client). */
export type Api = typeof routes;
