import { expect, test as setup } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const authFile = path.join("e2e", ".auth", "user.json");
const email = process.env.E2E_TEST_EMAIL;
const password = process.env.E2E_TEST_PASSWORD;

setup("authenticate test user", async ({ page }) => {
  fs.mkdirSync(path.dirname(authFile), { recursive: true });

  if (!email || !password) {
    fs.writeFileSync(authFile, JSON.stringify({ cookies: [], origins: [] }));
    setup.skip(true, "Set E2E_TEST_EMAIL and E2E_TEST_PASSWORD for authenticated flows.");
    return;
  }

  // TermsGate blocks the login form until terms_accepted_v1 is set (Apple 1.2).
  await page.addInitScript(() => {
    localStorage.setItem("terms_accepted_v1", "true");
  });

  await page.goto("/login");

  // Fallback if init script did not run (e.g. cross-origin edge case).
  const termsButton = page.getByRole("button", { name: /I agree/i });
  if (await termsButton.isVisible().catch(() => false)) {
    await termsButton.click();
  }

  // Target the fields by their exact labels rather than a loose regex. The
  // password field now sits next to a "Show password" reveal toggle, which
  // /password/i also matched — two elements, and Playwright's strict mode fails
  // the run. Exact labels can't collide with a control that merely mentions the
  // field it acts on.
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: /^log in$/i }).click();

  await expect(page).not.toHaveURL(/\/login/);
  await page.context().storageState({ path: authFile });
});
