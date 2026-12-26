// What Cloudflare runs: the built app as static files, and the API for everything under /api.
import { bindings, defineConfig } from "cf/config";

/**
 * Cloudflare's id for the connection to the live database (Hyperdrive). Not a secret.
 *
 * Its query caching must stay off: it's on by default and reuses reads for up to a minute, so
 * someone who signed out could still look signed in.
 */
const HYPERDRIVE_ID = "00000000000000000000000000000000";

export default defineConfig(({ mode }) => {
  // `npm run dev:memory`: every value comes from that script, so nothing real can be used.
  const memory = mode === "memory";
  const fromScript = (name: string) => bindings.text(process.env[name] ?? "");
  return {
    worker: {
      name: "spotup",
      compatibilityDate: "2026-12-25",
      entrypoint: "./src/api/worker.ts",
      assets: {
        notFoundHandling: "single-page-application",
        runWorkerFirst: ["/api/*"],
      },
      observability: { enabled: true },
      env: {
        HYPERDRIVE: bindings.hyperdrive({ id: HYPERDRIVE_ID }),
        ...(memory
          ? {
              APP_URL: fromScript("APP_URL"),
              BETTER_AUTH_SECRET: fromScript("BETTER_AUTH_SECRET"),
              DEV_TOOLS: fromScript("DEV_TOOLS"),
            }
          : {
              APP_URL: bindings.secret(),
              BETTER_AUTH_SECRET: bindings.secret(),
              GOOGLE_CLIENT_ID: bindings.secret(),
              GOOGLE_CLIENT_SECRET: bindings.secret(),
            }),
      },
    },
  };
});
