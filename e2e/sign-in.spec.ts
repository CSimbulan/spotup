import { expect, test, type Page } from "@playwright/test";

/** The code from the newest email to `email`, which dev:memory keeps instead of sending. */
async function emailedCode(page: Page, email: string): Promise<string> {
  const res = await page.request.get(`/api/dev/last-email?to=${encodeURIComponent(email)}`);
  const message = (await res.json()) as { text: string } | null;
  return /\b\d{6}\b/.exec(message?.text ?? "")![0];
}

test("sign in with an emailed code, stay signed in, then sign out", async ({ page }, info) => {
  const email = `ann-${info.project.name}@example.com`;
  await page.goto("/");
  await page.getByRole("link", { name: "Sign In" }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send Code" }).click();
  await expect(page.getByText("We sent a 6-digit code")).toBeVisible();

  const code = await emailedCode(page, email);
  await page.getByLabel("Code").fill(code === "000000" ? "111111" : "000000");
  await page.getByRole("button", { name: "Sign In" }).click();
  await expect(page.getByRole("alert")).toHaveText(/That code isn't right/);

  // As if pasted with a space, the way some mail apps show it.
  await page.getByLabel("Code").fill(`${code.slice(0, 3)} ${code.slice(3)}`);
  await page.getByRole("button", { name: "Sign In" }).click();
  await expect(page.getByText(`Signed in as ${email}`)).toBeVisible();

  await page.reload();
  await expect(page.getByText(`Signed in as ${email}`)).toBeVisible();

  await page.getByRole("button", { name: "Sign Out" }).click();
  await expect(page.getByRole("link", { name: "Sign In" })).toBeVisible();
  expect((await page.request.get("/api/me")).status()).toBe(401);
});
