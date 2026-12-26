import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { APP_NAME } from "../../shared/brand";
import { api } from "../api";
import { authClient } from "../auth-client";
import { GoogleIcon } from "../GoogleIcon";
import { Button, TextField } from "../ui";

type Methods = { google: boolean; emailCode: boolean };
type Failure = { status?: number; code?: string } | null;

/** What went wrong, in plain words. */
function explain(error: Failure): string {
  if (error?.status === 429) return "Too many tries. Wait a minute, then try again.";
  if (error?.code === "INVALID_OTP") return "That code isn't right. Check it and try again.";
  if (error?.code === "OTP_EXPIRED" || error?.code === "TOO_MANY_ATTEMPTS")
    return "That code no longer works. Send a new one.";
  return "Something went wrong. Check your connection and try again.";
}

export function SignIn() {
  const navigate = useNavigate();
  const [methods, setMethods] = useState<Methods | null>(null);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    api.config
      .$get()
      .then((res) => res.json())
      .then((found) => current && setMethods(found))
      .catch(() => current && setError(explain(null)));
    return () => {
      current = false;
    };
  }, []);

  /** Runs one request at a time and shows what went wrong. True when it worked. */
  async function attempt(request: () => Promise<{ error: Failure }>): Promise<boolean> {
    setBusy(true);
    setError("");
    const failure = await request().then(
      (result) => (result.error ? explain(result.error) : ""),
      () => explain(null),
    );
    setError(failure);
    setBusy(false);
    return !failure;
  }

  async function sendCode(event?: FormEvent) {
    event?.preventDefault();
    const send = () => authClient.emailOtp.sendVerificationOtp({ email, type: "sign-in" });
    if (await attempt(send)) {
      setCode("");
      setSent(true);
    }
  }

  async function signIn(event: FormEvent) {
    event.preventDefault();
    if (await attempt(() => authClient.signIn.emailOtp({ email, otp: code }))) {
      await navigate({ to: "/" });
    }
  }

  return (
    <div className="mx-auto flex max-w-sm flex-col gap-5 rounded-xl border border-line bg-surface p-6">
      <h1 className="text-2xl font-bold">Sign In</h1>
      <p className="text-sm text-muted">
        New to {APP_NAME}? This creates your account too. There&apos;s no password to remember.
      </p>

      {methods?.google && !sent ? (
        <Button
          look="neutral"
          disabled={busy}
          onClick={() =>
            void attempt(() => authClient.signIn.social({ provider: "google", callbackURL: "/" }))
          }
        >
          <GoogleIcon />
          Continue with Google
        </Button>
      ) : null}

      {methods?.emailCode && !sent ? (
        <form onSubmit={(e) => void sendCode(e)} className="flex flex-col gap-4">
          <TextField
            id="email"
            label="Email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Button type="submit" disabled={busy}>
            Send Code
          </Button>
        </form>
      ) : null}

      {sent ? (
        <form onSubmit={(e) => void signIn(e)} className="flex flex-col gap-4">
          <p className="text-sm">
            We sent a 6-digit code to <strong className="break-all">{email}</strong>.
          </p>
          <TextField
            id="code"
            label="Code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            title="The 6 digits from the email"
            required
            autoFocus
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          />
          <Button type="submit" disabled={busy}>
            Sign In
          </Button>
          <div className="flex gap-3">
            <Button
              look="outline"
              className="grow"
              disabled={busy}
              onClick={() => {
                setSent(false);
                setError("");
              }}
            >
              Change Email
            </Button>
            <Button look="outline" className="grow" disabled={busy} onClick={() => void sendCode()}>
              Resend Code
            </Button>
          </div>
        </form>
      ) : null}

      <p role="alert" className="text-sm text-danger empty:hidden">
        {error}
      </p>
    </div>
  );
}
