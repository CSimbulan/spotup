import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/api/db/schema.ts",
  out: "./drizzle",
  // Only `drizzle-kit migrate` connects, and only when this is set on purpose.
  dbCredentials: { url: process.env.MIGRATE_DATABASE_URL ?? "" },
});
