import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import type * as schema from "./schema";

/** Any Postgres connection: node-postgres on Cloudflare, PGlite (in memory) in tests. */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;
