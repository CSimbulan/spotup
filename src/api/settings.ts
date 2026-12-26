// The API's settings, read from environment variables. No Cloudflare imports, so tests can use it.

type Env = Record<string, unknown>;

export type Settings = {
  /** The site's own address, such as https://spotup.example. Never taken from a request. */
  appUrl: string;
  authSecret: string;
  /** Null hides "Google" on the sign-in page. */
  google: { clientId: string; clientSecret: string } | null;
  /** Null means email can't be sent (except by devTools, which keeps it in memory). */
  email: { apiKey: string; from: string } | null;
  /** Local development and tests only: emails stay in memory and can be read back. */
  devTools: boolean;
};

const text = (env: Env, name: string) => {
  const value = env[name];
  return typeof value === "string" ? value.trim() : "";
};

/** Settings the API can't run without that aren't set. */
export function missingSettings(env: Env): string[] {
  return ["APP_URL", "BETTER_AUTH_SECRET"].filter((name) => !text(env, name));
}

const isLocal = (url: string) => ["localhost", "127.0.0.1"].includes(new URL(url).hostname);

/** `requestUrl` is the address this request came to; Cloudflare only passes on our own. */
export function readSettings(env: Env, requestUrl: string): Settings {
  const missing = missingSettings(env);
  if (missing.length) throw new Error(`Missing settings: ${missing.join(", ")}`);
  const appUrl = new URL(text(env, "APP_URL")).origin;
  const clientId = text(env, "GOOGLE_CLIENT_ID");
  const clientSecret = text(env, "GOOGLE_CLIENT_SECRET");
  const apiKey = text(env, "BREVO_API_KEY");
  const from = text(env, "EMAIL_FROM");
  return {
    appUrl,
    authSecret: text(env, "BETTER_AUTH_SECRET"),
    google: clientId && clientSecret ? { clientId, clientSecret } : null,
    email: apiKey && from ? { apiKey, from } : null,
    // All three must hold: neither a stray DEV_TOOLS nor publishing a build made for local
    // testing can turn this on for the live site.
    devTools: text(env, "DEV_TOOLS") === "true" && isLocal(appUrl) && isLocal(requestUrl),
  };
}
