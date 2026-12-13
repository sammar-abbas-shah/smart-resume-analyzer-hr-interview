const { test, expect } = require("@playwright/test");
test("jobseeker registration, recovery and profile editing", async ({
  page,
}) => {
  const email = "ui-test@example.test";
  await page.goto("/");
  await page.getByRole("link", { name: "Sign up" }).click();
  await page.getByRole("link", { name: /Jobseeker/ }).click();
  await page.getByLabel("Full name").fill("Test Applicant");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("Demo-only-123");
  await page.getByLabel("Confirm password").fill("Demo-only-123");
  await page.getByRole("button", { name: "Create account" }).click();
  const code = await page.locator("output").innerText();
  await page.getByRole("link", { name: "Continue to dashboard" }).click();
  await page.goto("/jobseeker/profile");
  await page.getByRole("button", { name: "Edit profile" }).click();
  await page.getByLabel("Phone", { exact: true }).fill("000000000");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(
    page.locator("main").getByText("000000000", { exact: true }),
  ).toBeVisible();
  await page.goto("/jobseeker/settings");
  await page.locator("main").getByRole("button", { name: "Sign out" }).click();
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Recovery code").fill(code);
  await page.getByLabel("New password").fill("Demo-only-456");
  await page.getByLabel("Confirm password").fill("Demo-only-456");
  await page.getByRole("button", { name: "Reset password" }).click();
  await expect(page.locator(".success")).toContainText("reset successfully");
  const replacement = await page.locator("output").innerText();
  expect(replacement).not.toBe(code);
  await page.getByRole("link", { name: "Back to sign in" }).click();
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Recovery code").fill(code);
  await page.getByLabel("New password").fill("Demo-only-456");
  await page.getByLabel("Confirm password").fill("Demo-only-456");
  await page.getByRole("button", { name: "Reset password" }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("Invalid email or recovery code");
  await page.getByLabel("Recovery code").fill(replacement);
  await page.getByRole("button", { name: "Reset password" }).click();
  await expect(page.locator(".success")).toContainText("reset successfully");
  await expect(page.locator("output")).not.toHaveText(replacement);
  await page.getByRole("link", { name: "Back to sign in" }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("Demo-only-456");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Applicant Home" }),
  ).toBeVisible();
});
