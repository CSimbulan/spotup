import { Link, Outlet } from "@tanstack/react-router";
import { APP_NAME } from "../../shared/brand";
import { authClient } from "../auth-client";
import { Button } from "../ui";

export function Layout() {
  const { data: session, isPending } = authClient.useSession();
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-2">
          <Link to="/" className="flex items-center gap-2.5 text-lg font-bold">
            <img src="/logo-256.png" alt="" width={36} height={36} />
            {APP_NAME}
          </Link>
          {isPending ? null : session ? (
            <Button look="neutral" onClick={() => void authClient.signOut()}>
              Sign Out
            </Button>
          ) : (
            <Link to="/signin" className="flex min-h-11 items-center font-semibold text-link">
              Sign In
            </Link>
          )}
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl grow px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}
