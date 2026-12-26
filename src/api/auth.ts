import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth/minimal";
import { emailOTP } from "better-auth/plugins/email-otp";
import { APP_NAME } from "../shared/brand";
import type { Db } from "./db/client";
import { accounts, rateLimits, sessions, users, verifications } from "./db/schema";
import { sendEmail, signInCodeEmail } from "./email";
import type { Settings } from "./settings";

const DAY = 60 * 60 * 24;
const CODE_MINUTES = 10;

export type AuthServices = {
  db: Db;
  settings: Settings;
  /** Keeps work going after the response is sent (Cloudflare stops it otherwise). */
  waitUntil: (task: Promise<unknown>) => void;
};

/**
 * Sign-in with Google or an emailed code; there are no passwords. Made fresh for each request,
 * because Cloudflare doesn't let requests share a database connection.
 */
export function createAuth({ db, settings, waitUntil }: AuthServices) {
  return betterAuth({
    appName: APP_NAME,
    baseURL: settings.appUrl,
    secret: settings.authSecret,
    trustedOrigins: [settings.appUrl],
    telemetry: { enabled: false },
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: {
        user: users,
        session: sessions,
        account: accounts,
        verification: verifications,
        rateLimit: rateLimits,
      },
    }),
    socialProviders: settings.google
      ? { google: { ...settings.google, prompt: "select_account" } }
      : {},
    // Long sessions: having to sign in again in a gym with no signal would lock people out.
    session: { expiresIn: 60 * DAY, updateAge: DAY },
    // Off in local development, where every request looks like the same visitor.
    rateLimit: { enabled: !settings.devTools, storage: "database" },
    advanced: {
      // Cloudflare sets this header itself, so visitors can't fake it.
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
      backgroundTasks: { handler: waitUntil },
    },
    plugins: [
      emailOTP({
        otpLength: 6,
        expiresIn: CODE_MINUTES * 60,
        allowedAttempts: 5,
        storeOTP: "hashed",
        async sendVerificationOTP({ email, otp, type }) {
          if (type !== "sign-in") throw new Error(`Unexpected code type: ${type}`);
          await sendEmail(signInCodeEmail(email, otp, CODE_MINUTES), settings);
        },
      }),
    ],
  });
}
