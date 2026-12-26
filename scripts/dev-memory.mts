// Runs the app and API locally against a throwaway Postgres that lives in memory (PGlite), with
// emails kept in memory too. Used for local work, browser checks and the Playwright tests, so none
// of them can touch the live database or send real email. Everything is lost when it stops.
//
// With --built it serves the finished build instead, as Cloudflare would (npm run preview:memory).
//
// It also stops when whatever launched it disappears (an interrupted test run, a closed terminal):
// on Windows, child processes would otherwise keep running in the background.
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { join } from "node:path";
import { serveMemoryPostgres } from "./memory-postgres.mts";
import { ancestorsOf, isRunning, killTree, projectRoot } from "./processes.mts";

const port = process.env.PORT ?? "5173";

const database = await PGlite.create();
await migrate(drizzle(database), { migrationsFolder: join(projectRoot, "drizzle") });
const server = await serveMemoryPostgres(database);
console.log(`In-memory Postgres on port ${server.port}`);

const vite = join(projectRoot, "node_modules", "vite", "bin", "vite.js");
const options = {
  cwd: projectRoot,
  stdio: "inherit" as const,
  env: {
    ...process.env,
    CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE: server.url,
    APP_URL: `http://localhost:${port}`,
    BETTER_AUTH_SECRET: randomBytes(32).toString("base64"),
    DEV_TOOLS: "true",
  },
};
const built = process.argv.includes("--built");
if (built) {
  const build = spawnSync(process.execPath, [vite, "build", "--mode", "memory"], options);
  if (build.status !== 0) process.exit(build.status ?? 1);
}
const child = spawn(
  process.execPath,
  [vite, built ? "preview" : "dev", "--mode", "memory", "--port", port, "--strictPort"],
  options,
);

let stopping = false;
async function shutdown(code: number, reason?: string) {
  if (stopping) return;
  stopping = true;
  if (reason) console.log(`[dev:memory] ${reason}: stopping the dev server and database.`);
  if (child.pid && child.exitCode === null) killTree(child.pid);
  server.close();
  await database.close().catch(() => {});
  process.exit(code);
}

child.on("exit", (code) => void shutdown(code ?? 0));
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) {
  process.on(signal, () => void shutdown(0));
}

const launchers = ancestorsOf(process.pid).slice(0, 5);
setInterval(() => {
  if (launchers.some((pid) => !isRunning(pid))) void shutdown(0, "Whatever started this stopped");
}, 2000).unref();
