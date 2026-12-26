// Sends email through Brevo (https://developers.brevo.com), as Maple Flow does. With devTools on,
// nothing is sent: emails are printed and kept in memory for tests and local sign-in.
import { APP_NAME } from "../shared/brand";
import type { Settings } from "./settings";

export type Email = { to: string; subject: string; text: string; html: string };

/** Emails "sent" while devTools is on, newest last (at most 20). */
export const outbox: Email[] = [];

/** "SpotUp <hello@example.com>" or a bare address, as Brevo's sender object. */
export function parseSender(from: string): { name?: string; email: string } {
  const match = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(from);
  return match ? { name: match[1] || undefined, email: match[2]! } : { email: from.trim() };
}

export async function sendEmail(
  email: Email,
  settings: Pick<Settings, "email" | "devTools">,
): Promise<void> {
  if (settings.devTools) {
    outbox.push(email);
    if (outbox.length > 20) outbox.shift();
    console.info(`[email] To: ${email.to}\n[email] ${email.subject}\n${email.text}`);
    return;
  }
  // Never print the message here: its code signs someone in.
  if (!settings.email) throw new Error("Email isn't set up, so the message can't be sent");
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "api-key": settings.email.apiKey,
      "content-type": "application/json",
      accept: "application/json",
    },
    body: JSON.stringify({
      sender: parseSender(settings.email.from),
      to: [{ email: email.to }],
      subject: email.subject,
      textContent: email.text,
      htmlContent: email.html,
    }),
  });
  if (!res.ok) throw new Error(`Brevo couldn't send the email (${res.status})`);
}

/** The sign-in code email. `code` is always digits, so it needs no escaping. */
export function signInCodeEmail(to: string, code: string, minutes: number): Email {
  const outro = `The code works for ${minutes} minutes. If you didn't ask for it, you can ignore this email.`;
  return {
    to,
    subject: `${code} is your ${APP_NAME} code`,
    text: `Your ${APP_NAME} sign-in code is ${code}\n\n${outro}`,
    html: `<!doctype html>
<html><body style="margin:0;padding:24px 12px;background:#f4f6fa">
<div style="max-width:440px;margin:0 auto;padding:28px 32px;background:#ffffff;border-radius:12px;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:#14284b">
<div style="font-size:20px;font-weight:700">${APP_NAME}</div>
<p style="margin:16px 0 8px;font-size:15px">Your sign-in code:</p>
<div style="font-size:34px;font-weight:700;letter-spacing:6px">${code}</div>
<p style="margin:16px 0 0;font-size:13px;line-height:1.5;color:#4b5a75">${outro}</p>
</div></body></html>`,
  };
}
