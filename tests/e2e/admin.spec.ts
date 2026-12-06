import { expect, test, type Page } from "@playwright/test";

const PASSWORD = "Password123!";

async function signIn(page: Page, email: string, expectedUrl: RegExp) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(expectedUrl);
}

async function signOut(page: Page) {
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
}

test("non-admins cannot reach the management screens", async ({ page }) => {
  await signIn(page, "patient@clinic.test", /\/appointments$/);
  await page.goto("/admin/services");
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/admin/doctors");
  await expect(page).toHaveURL(/\/$/);
});

test("admin adds a service, assigns it to a doctor, and patients can then book it", async ({ page }) => {
  await signIn(page, "admin@clinic.test", /\/admin$/);
  await page.getByRole("link", { name: "Services" }).click();

  const add = page.locator("details", { hasText: "Add a service" });
  await add.getByText("Add a service").click();
  await add.getByLabel("Name").fill("E2E Physio");
  await add.getByLabel("Description").fill("Hands-on physiotherapy session");
  await add.getByLabel("Duration (minutes)").fill("45");
  await add.getByLabel("Price (USD)").fill("40");
  await add.getByRole("button", { name: "Add service" }).click();
  await expect(add.getByRole("status")).toHaveText("Service added");
  await expect(page.getByRole("heading", { name: "E2E Physio" })).toBeVisible();

  // Validation is reported next to the field and keeps what was typed.
  await add.getByLabel("Name").fill("Bad");
  await add.getByLabel("Duration (minutes)").fill("22");
  await add.getByRole("button", { name: "Add service" }).click();
  await expect(add.getByText("Use multiples of 5 minutes")).toBeVisible();
  await expect(add.getByLabel("Name")).toHaveValue("Bad");

  await page.getByRole("link", { name: "Doctors" }).click();
  await page.getByRole("link", { name: "Manage Dr. Amal Khoury" }).click();
  await page.getByLabel("E2E Physio").check();
  await page.getByRole("button", { name: "Save services" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();

  await signOut(page);
  await signIn(page, "patient@clinic.test", /\/appointments$/);
  await page.goto("/book");
  await page.getByRole("radio", { name: /E2E Physio/ }).click();
  await expect(page.getByRole("radio", { name: /Dr\. Amal Khoury/ })).toBeVisible();
  await expect(page.getByRole("radio", { name: /Dr\. Nadia Fares/ })).toHaveCount(0);
});

test("admin hides a service and it disappears from booking", async ({ page }) => {
  await signIn(page, "admin@clinic.test", /\/admin$/);
  await page.goto("/admin/services");
  const card = page.locator("li", { has: page.getByRole("heading", { name: "Annual Health Screening" }) });
  await card.getByRole("button", { name: /Active/ }).click();
  await expect(card.getByRole("button", { name: /Hidden/ })).toBeVisible();

  await signOut(page);
  await signIn(page, "patient@clinic.test", /\/appointments$/);
  await page.goto("/book");
  await expect(page.getByRole("radio", { name: /General Consultation/ })).toBeVisible();
  await expect(page.getByRole("radio", { name: /Annual Health Screening/ })).toHaveCount(0);
});

test("admin creates a doctor with a login, sets hours and time off, and the doctor can sign in", async ({ page }) => {
  const email = `newton-${Date.now()}@clinic.test`;
  await signIn(page, "admin@clinic.test", /\/admin$/);
  await page.goto("/admin/doctors");

  const add = page.locator("details", { hasText: "Add a doctor" });
  await add.getByText("Add a doctor").click();
  await add.getByLabel("Full name").fill("Dr. E2E Newton");
  await add.getByLabel("Specialty").fill("Physics");
  await add.getByLabel("Login email").fill(email);
  await add.getByRole("button", { name: "Create doctor" }).click();
  await expect(add.getByText("Provide both an email and a password")).toBeVisible();
  await add.getByLabel("Temporary password").fill(PASSWORD);
  await add.getByRole("button", { name: "Create doctor" }).click();

  await expect(page).toHaveURL(/\/admin\/doctors\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: "Dr. E2E Newton" })).toBeVisible();
  await expect(page.getByText(`Login: ${email}`)).toBeVisible();

  // Working hours: Monday 09:00-12:00, then an overlapping block is rejected.
  await page.getByRole("button", { name: "Add hours on Monday" }).click();
  await page.getByLabel("Monday start").fill("09:00");
  await page.getByLabel("Monday end").fill("12:00");
  await page.getByRole("button", { name: "Add hours on Monday" }).click();
  await page.getByLabel("Monday start").nth(1).fill("11:00");
  await page.getByLabel("Monday end").nth(1).fill("13:00");
  await page.getByRole("button", { name: "Save working hours" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Monday: working hours overlap" })).toBeVisible();

  await page.getByLabel("Monday start").nth(1).fill("13:00");
  await page.getByLabel("Monday end").nth(1).fill("15:00");
  await page.getByRole("button", { name: "Save working hours" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Monday start")).toHaveCount(2);

  // Time off
  await page.getByLabel("From").fill("2031-01-06T09:00");
  await page.getByLabel("Until").fill("2031-01-06T17:00");
  await page.getByLabel("Reason (optional)").fill("Conference");
  await page.getByRole("button", { name: "Add time off" }).click();
  await expect(page.getByText("2031-01-06 09:00 → 2031-01-06 17:00")).toBeVisible();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByText("2031-01-06 09:00 → 2031-01-06 17:00")).toHaveCount(0);

  await signOut(page);
  await signIn(page, email, /\/doctor$/);
  await expect(page.getByRole("heading", { name: "My schedule" })).toBeVisible();
});
