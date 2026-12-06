import { expect, test, type Page } from "@playwright/test";

const PASSWORD = "Password123!";

/** A weekday (Mon–Thu, so it's a Dr. Khoury working day) 4–11 days from now, as YYYY-MM-DD. */
function upcomingWorkday() {
  const d = new Date();
  for (let i = 4; i < 12; i++) {
    const c = new Date(d.getTime() + i * 86_400_000);
    if (c.getUTCDay() >= 1 && c.getUTCDay() <= 4) return c.toISOString().slice(0, 10);
  }
  throw new Error("unreachable");
}

async function register(page: Page, label: string) {
  const email = `${label}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@e2e.test`;
  await page.goto("/register");
  await page.getByLabel("Full name").fill(`E2E ${label}`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/appointments$/);
  return email;
}

async function chooseSlotFlow(page: Page, date: string) {
  await page.goto("/book");
  await page.getByRole("radio", { name: /General Consultation/ }).click();
  await page.getByRole("radio", { name: /Dr\. Amal Khoury/ }).click();
  await page.getByLabel("Date", { exact: true }).fill(date);
}

test.describe("access control", () => {
  test("anonymous visitors are sent to sign in and returned afterwards", async ({ page }) => {
    await page.goto("/book");
    await expect(page).toHaveURL(/\/login\?next=%2Fbook/);
    await page.getByLabel("Email").fill("patient@clinic.test");
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/book$/);
  });

  test("a patient cannot open the admin dashboard", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill("patient@clinic.test");
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/appointments$/);
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/$/);
  });

  test("wrong credentials show a generic error", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill("patient@clinic.test");
    await page.getByLabel("Password").fill("wrong-password1");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Invalid email or password" })).toBeVisible();
  });
});

test.describe("booking", () => {
  test("a new patient registers, books, and cancels an appointment", async ({ page }) => {
    await register(page, "solo");
    await chooseSlotFlow(page, upcomingWorkday());

    const firstSlot = page.getByRole("radiogroup", { name: "Available times" }).getByRole("radio").first();
    await firstSlot.click();
    await page.getByRole("button", { name: "Confirm booking" }).click();
    await expect(page.getByRole("heading", { name: /You're booked in/ })).toBeVisible();

    await page.getByRole("link", { name: "View my appointments" }).click();
    await expect(page.getByText("General Consultation · Dr. Amal Khoury")).toBeVisible();

    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByText("Nothing booked yet.")).toBeVisible();
    await expect(page.getByText("Cancelled")).toBeVisible();
  });

  test("a patient can reschedule an appointment to another time", async ({ page }) => {
    await register(page, "mover");
    await chooseSlotFlow(page, upcomingWorkday());
    const slots = page.getByRole("radiogroup", { name: "Available times" }).getByRole("radio");
    await slots.first().click();
    await page.getByRole("button", { name: "Confirm booking" }).click();
    await expect(page.getByRole("heading", { name: /You're booked in/ })).toBeVisible();

    await page.goto("/appointments");
    await page.getByRole("link", { name: "Reschedule" }).click();
    await expect(page.getByRole("heading", { name: "Reschedule appointment" })).toBeVisible();

    const newSlots = page.getByRole("radiogroup", { name: "Available times" }).getByRole("radio");
    await expect(newSlots.first()).toBeVisible();
    const newTime = (await newSlots.last().innerText()).trim();
    await newSlots.last().click();
    await page.getByRole("button", { name: /^Move to/ }).click();
    await expect(page.getByRole("heading", { name: "Appointment moved" })).toBeVisible();

    await page.getByRole("link", { name: "Back to my appointments" }).click();
    await expect(page.getByText(newTime, { exact: true })).toBeVisible();
    await expect(page.getByText("General Consultation · Dr. Amal Khoury")).toHaveCount(1);
  });

  test("someone else's appointment cannot be rescheduled", async ({ browser }) => {
    const [ctxA, ctxB] = [await browser.newContext(), await browser.newContext()];
    const [a, b] = [await ctxA.newPage(), await ctxB.newPage()];
    await register(a, "owner");
    await register(b, "intruder");
    await chooseSlotFlow(a, upcomingWorkday());
    await a.getByRole("radiogroup", { name: "Available times" }).getByRole("radio").first().click();
    await a.getByRole("button", { name: "Confirm booking" }).click();
    await expect(a.getByRole("heading", { name: /You're booked in/ })).toBeVisible();
    await a.goto("/appointments");
    const href = await a.getByRole("link", { name: "Reschedule" }).getAttribute("href");

    const response = await b.goto(href!);
    expect(response?.status()).toBe(404);
    await ctxA.close();
    await ctxB.close();
  });

  test("a slot taken by one patient disappears for the next", async ({ browser }) => {
    const date = upcomingWorkday();
    const [ctxA, ctxB] = [await browser.newContext(), await browser.newContext()];
    const [a, b] = [await ctxA.newPage(), await ctxB.newPage()];
    await register(a, "alice");
    await register(b, "bob");

    await chooseSlotFlow(a, date);
    await chooseSlotFlow(b, date);
    const slotsA = a.getByRole("radiogroup", { name: "Available times" }).getByRole("radio");
    const slotsB = b.getByRole("radiogroup", { name: "Available times" }).getByRole("radio");
    await expect(slotsB.first()).toBeVisible();
    const taken = (await slotsA.first().innerText()).trim();

    await slotsA.first().click();
    await a.getByRole("button", { name: "Confirm booking" }).click();
    await expect(a.getByRole("heading", { name: /You're booked in/ })).toBeVisible();

    // Bob still has the stale page open and tries the same slot: the server refuses it.
    await slotsB.filter({ hasText: taken }).first().click();
    await b.getByRole("button", { name: "Confirm booking" }).click();
    await expect(b.getByRole("alert").filter({ hasText: /no longer available|just booked/i })).toBeVisible();
    await expect(b.getByRole("radio", { name: taken, exact: true })).toHaveCount(0);

    await ctxA.close();
    await ctxB.close();
  });
});

test.describe("staff views", () => {
  test("admin sees appointments and doctor sees their own schedule", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill("admin@clinic.test");
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
    await expect(page.getByRole("table")).toBeVisible();

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
    await page.goto("/login");
    await page.getByLabel("Email").fill("dr.amal@clinic.test");
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/doctor$/);
    await expect(page.getByRole("heading", { name: "My schedule" })).toBeVisible();
  });
});
