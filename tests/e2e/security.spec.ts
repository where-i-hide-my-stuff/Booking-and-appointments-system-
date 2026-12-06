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
