import { expect, test } from "@playwright/test";

test("repeated wrong passwords lock the account for a while", async ({ page }) => {
  const email = `lockout-${Date.now()}@e2e.test`;
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);

  for (let attempt = 1; attempt <= 5; attempt++) {
    await page.getByLabel("Password").fill(`wrong-password-${attempt}`);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Invalid email or password" })).toBeVisible();
  }

  // The sixth attempt is refused outright, even with a different password.
  await page.getByLabel("Password").fill("Password123!");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /Too many attempts/ })).toBeVisible();

  // Other accounts are unaffected.
  await page.getByLabel("Email").fill("patient@clinic.test");
  await page.getByLabel("Password").fill("Password123!");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/appointments$/);
});

test("Back after signing out cannot show a private page", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("patient@clinic.test");
  await page.getByLabel("Password").fill("Password123!");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/appointments$/);

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/$/);

  await page.goBack();
  // The server is asked again, sees no session and sends the visitor to sign in.
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign out" })).toHaveCount(0);
});

test("pages and sign-in redirects are never cacheable", async ({ request }) => {
  const redirect = await request.get("/appointments", { maxRedirects: 0 });
  expect(redirect.status()).toBe(307);
  expect(redirect.headers()["cache-control"]).toContain("no-store");

  const login = await request.get("/login");
  expect(login.headers()["cache-control"]).toContain("no-store");
});
