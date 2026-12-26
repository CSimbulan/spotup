# SpotUp

Track your basketball shots from every spot on the court. A rebuild of
[basketball-shot-tracker](https://github.com/CSimbulan/basketball-shot-tracker) (2020).

Work in progress: sign-in works, and the court comes next.

## Run it

Needs Node 22.

```sh
npm install
npm run dev:memory
```

This opens the app on http://localhost:5173 with a Postgres that lives in memory, so there's
nothing to set up and nothing is kept. Emails aren't sent: sign in with any made-up address and
read its code at `http://localhost:5173/api/dev/last-email?to=<address>` or in the terminal.

| Command                  | What it does                                                 |
| ------------------------ | ------------------------------------------------------------ |
| `npm run preview:memory` | The same, but serving the finished build as Cloudflare would |
| `npm run lint`           | Lint. Also: `npm run typecheck`, `npm run format`            |
| `npm test`               | Unit and API tests, on an in-memory Postgres                 |
| `npm run test:e2e`       | Browser tests on desktop and phone sizes                     |
| `npm run db:generate`    | Write a migration after changing `src/api/db/schema.ts`      |

## How it's put together

- `src/app/`: the app (React, TanStack Router, Tailwind)
- `src/api/`: the API (Hono, Better Auth, Drizzle). Only `worker.ts` knows about Cloudflare
- `src/shared/`: code both use
- `drizzle/`: database migrations
