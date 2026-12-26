import { APP_NAME, TAGLINE } from "../../shared/brand";
import { authClient } from "../auth-client";

export function Home() {
  const { data: session } = authClient.useSession();
  return (
    <div className="flex flex-col items-center gap-4 py-10 text-center">
      <img src="/logo-256.png" alt="" width={128} height={128} />
      <h1 className="text-3xl font-bold">{APP_NAME}</h1>
      <p className="text-muted">{TAGLINE}</p>
      {session ? (
        <p>
          Signed in as <strong className="break-all">{session.user.email}</strong>
        </p>
      ) : null}
    </div>
  );
}
