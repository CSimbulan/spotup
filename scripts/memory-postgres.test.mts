import { PGlite } from "@electric-sql/pglite";
import { once } from "node:events";
import { connect } from "node:net";
import { setTimeout as wait } from "node:timers/promises";
import pg from "pg";
import { afterAll, beforeAll, expect, it } from "vitest";
import { serveMemoryPostgres } from "./memory-postgres.mts";

let db: PGlite;
let server: Awaited<ReturnType<typeof serveMemoryPostgres>>;
beforeAll(async () => {
  db = await PGlite.create();
  await db.exec("create table notes (body text not null)");
  server = await serveMemoryPostgres(db);
});
afterAll(async () => {
  server.close();
  await db.close();
});

async function client() {
  const c = new pg.Client({ connectionString: server.url });
  c.on("error", () => {});
  await c.connect();
  return c;
}

const int = (n: number) => Buffer.from(Uint32Array.of(n).buffer).swap32();
const message = (type: string, body: Buffer) =>
  Buffer.concat([Buffer.from(type), int(body.length + 4), body]);
const parse = (sql: string) => message("P", Buffer.from(`\0${sql}\0\0\0`));
const bind = message("B", Buffer.alloc(8));
const execute = message("E", Buffer.alloc(5));
const sync = message("S", Buffer.alloc(0));

/** A connection that sends raw protocol messages, to control exactly when each one arrives. */
async function rawConnection() {
  const socket = connect(server.port, "127.0.0.1");
  await once(socket, "connect");
  const startup = Buffer.concat([int(196608), Buffer.from("user\0postgres\0\0")]);
  socket.write(Buffer.concat([int(startup.length + 4), startup]));
  await wait(100);
  socket.read();
  let received = "";
  socket.on("data", (data) => (received += data.toString("latin1")));
  return { socket, received: () => received };
}

it("keeps queries apart when their messages arrive mixed together", async () => {
  const [a, b] = await Promise.all([rawConnection(), rawConnection()]);
  a.socket.write(Buffer.concat([parse("select 'for-a'"), bind]));
  await wait(50);
  b.socket.write(Buffer.concat([parse("select 'for-b'"), bind, execute, sync]));
  await wait(50);
  a.socket.write(Buffer.concat([execute, sync]));
  await expect.poll(a.received).toContain("for-a");
  await expect.poll(b.received).toContain("for-b");
  expect(a.received()).not.toContain("for-b");
  a.socket.destroy();
  b.socket.destroy();
});

it("makes others wait until a transaction ends", async () => {
  const [a, b] = await Promise.all([client(), client()]);
  await a.query("begin");
  await a.query("insert into notes values ($1)", ["kept"]);
  let answered = false;
  const count = b.query("select count(*)::int as n from notes").then((r) => {
    answered = true;
    return r.rows[0].n;
  });
  await wait(100);
  expect(answered).toBe(false);
  await a.query("commit");
  expect(await count).toBe(1);
  await Promise.all([a.end(), b.end()]);
});

it("undoes a transaction whose client disappears", async () => {
  const a = await client();
  await a.query("begin");
  await a.query("delete from notes");
  (a as unknown as { connection: { stream: { destroy(): void } } }).connection.stream.destroy();
  const b = await client();
  expect((await b.query("select count(*)::int as n from notes")).rows[0].n).toBe(1);
  await b.end();
});

it("keeps working after a query fails", async () => {
  const a = await client();
  await expect(a.query("select * from missing where id = $1", [1])).rejects.toThrow("missing");
  expect((await a.query("select $1::int as n", [7])).rows[0].n).toBe(7);
  await a.end();
});
