// Cloudflare's entry point: the only file that knows about Cloudflare. It opens one database
// connection per request (they can't be shared) and closes it once everything is done.
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { app } from "./app";
import * as schema from "./db/schema";
import { missingSettings, readSettings } from "./settings";

type WorkerEnv = Record<string, unknown> & { HYPERDRIVE: { connectionString: string } };
type WorkerContext = { waitUntil(task: Promise<unknown>): void };

export default {
  async fetch(request: Request, env: WorkerEnv, ctx: WorkerContext): Promise<Response> {
    const missing = missingSettings(env);
    if (missing.length) {
      console.error(`Missing settings: ${missing.join(", ")}`);
      return Response.json({ error: "The server isn't set up yet" }, { status: 503 });
    }

    let client: pg.Client | undefined;
    let closing = false;
    const tasks: Promise<unknown>[] = [];
    const services = {
      settings: readSettings(env, request.url),
      waitUntil: (task: Promise<unknown>) => void tasks.push(task),
      /** Connects on first use, so requests that need no data don't wake the database. */
      get db() {
        if (!client) {
          client = new pg.Client({ connectionString: env.HYPERDRIVE.connectionString });
          // A failed connection also fails the query waiting on it, which is where it's handled.
          client.connect().catch(() => {});
          client.on("error", (err) => {
            // Cloudflare also reports the connection we close ourselves.
            if (!closing) console.error("Database connection lost", err);
          });
        }
        return drizzle(client, { schema });
      },
    };

    try {
      return await app.fetch(request, services);
    } finally {
      const close = () => {
        closing = true;
        return client?.end().catch(() => {});
      };
      ctx.waitUntil(Promise.allSettled(tasks).then(close));
    }
  },
};
