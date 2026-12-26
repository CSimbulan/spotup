// Lets normal Postgres clients connect to PGlite, a Postgres that runs in this process's memory.
//
// PGlite has a single session, so connections have to take turns. A query arrives as several
// messages (parse, bind, execute, sync), and @electric-sql/pglite-socket takes turns between
// messages: two requests at once got each other's queries ('portal "" does not exist', right
// codes refused). Here a turn lasts for a whole query, or a whole transaction.
import type { PGlite } from "@electric-sql/pglite";
import { createServer, type AddressInfo, type Socket } from "node:net";

const STARTUP = 196608; // protocol 3.0
const SSL_REQUEST = 80877103;
/** Messages that end a turn: a password, a simple query and a sync. */
const ENDS_TURN = new Set(["p", "Q", "S"]);

export async function serveMemoryPostgres(db: PGlite) {
  let lastTurn = Promise.resolve();

  /** Waits for every earlier turn to finish, then returns the function that ends this one. */
  async function takeTurn(): Promise<() => void> {
    const earlier = lastTurn;
    let end!: () => void;
    lastTurn = new Promise((resolve) => (end = resolve));
    await earlier;
    return end;
  }

  async function serve(socket: Socket) {
    let buffer = Buffer.alloc(0);
    let started = false;
    let batch: Buffer[] = [];
    let endTurn: (() => void) | null = null;

    /** Takes the next whole message off the buffer, or null until more data arrives. */
    function nextMessage(): Buffer | null {
      const lengthAt = started ? 1 : 0;
      if (buffer.length < lengthAt + 4) return null;
      const size = lengthAt + buffer.readInt32BE(lengthAt);
      if (buffer.length < size) return null;
      const message = buffer.subarray(0, size);
      buffer = buffer.subarray(size);
      return message;
    }

    async function run(messages: Buffer[]) {
      endTurn ??= await takeTurn();
      for (const message of messages) {
        const reply = await db.execProtocolRaw(new Uint8Array(message));
        if (reply.length && socket.writable) socket.write(reply);
      }
      // An open transaction keeps its turn until it commits or rolls back.
      if (!db.isInTransaction()) {
        endTurn();
        endTurn = null;
      }
    }

    try {
      for await (const data of socket) {
        buffer = Buffer.concat([buffer, data as Buffer]);
        for (let message = nextMessage(); message; message = nextMessage()) {
          if (!started) {
            const kind = message.readInt32BE(4);
            if (kind === SSL_REQUEST) {
              socket.write("N");
              continue;
            }
            if (kind !== STARTUP) return;
            started = true;
            await run([message]);
            continue;
          }
          const type = String.fromCharCode(message[0]!);
          if (type === "X") return;
          batch.push(message);
          if (!ENDS_TURN.has(type)) continue;
          const messages = batch;
          batch = [];
          await run(messages);
        }
      }
    } catch (err) {
      // Clients that vanish (a stopped dev server) are normal here; anything else isn't.
      if ((err as NodeJS.ErrnoException).code !== "ECONNRESET") console.error(err);
    } finally {
      if (endTurn) {
        if (db.isInTransaction()) await db.exec("ROLLBACK").catch(console.error);
        (endTurn as () => void)();
      }
      socket.destroy();
    }
  }

  const server = createServer((socket) => void serve(socket));
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject).listen(0, "127.0.0.1", resolve);
  });
  const { port } = server.address() as AddressInfo;
  return {
    port,
    url: `postgres://postgres:postgres@127.0.0.1:${port}/postgres`,
    close: () => void server.close(),
  };
}
