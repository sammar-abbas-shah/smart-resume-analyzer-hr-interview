const { test, expect } = require("@playwright/test");
const { execFileSync } = require("node:child_process");
const python = require("../../scripts/python.cjs");

const signIn = async (page, name) => {
  await page.goto("/");
  await page.getByRole("button", { name, exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
};

test("extracts synthetic DOCX, text PDF, photo and scanned PDF in Brave", async ({ page }) => {
  const data = JSON.parse(execFileSync(python, ["tests/make_cv_fixtures.py"], { encoding: "utf8", maxBuffer: 4 * 1024 * 1024 }));
  await signIn(page, "Jobseeker Demo");
  for (const [name, base64] of Object.entries(data)) {
    await test.step(name, async () => {
      const mimeType = name.endsWith(".pdf") ? "application/pdf" : name.endsWith(".png") ? "image/png" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
      await page.getByLabel("CV file (up to 10 MB)").setInputFiles({ name, mimeType, buffer: Buffer.from(base64, "base64") });
      await page.getByRole("button", { name: "Upload and analyze CV", exact: true }).click();
      const summary = page.locator("summary").filter({ hasText: name });
      await expect(summary).toBeVisible({ timeout: 45_000 });
      await summary.click();
      const panel = page.locator("section").filter({ has: page.getByRole("heading", { name:"Universal CV analyzer" }) });
      await expect(panel.getByText(/Python/i).first()).toBeVisible();
      await summary.click();
    });
  }
});

test("scheduled availability, persisted interview drafts and deadline controls", async ({ page: hr, browser, baseURL }) => {
  await signIn(hr, "TechLogix HR");
  await hr.goto("/hr/ai-interviews");
  const eligible = hr.getByLabel("Eligible applicant");
  const application = eligible.getByRole("option", { name: /Demo Applicant One/i }).first();
  await eligible.selectOption(await application.getAttribute("value"));
  await hr.locator("[name='difficulty']").selectOption("Hard");
  await hr.locator("[name='interview_type']").selectOption("Technical");
  await hr.getByLabel("Number of questions").selectOption("5");
  await hr.locator("[name='duration_minutes']").fill("5");
  await hr.getByRole("button", { name:"Generate questions", exact:true }).click();
  await expect(hr.getByRole("heading", {name:"Generated questions preview"})).toBeVisible();
  await expect(hr.getByText(/^Question \d+ /)).toHaveCount(5);

  async function schedule(at) {
    await hr.getByLabel("Date", { exact:true }).fill(at.toLocaleDateString("sv-SE"));
    await hr.getByLabel("Time", { exact:true }).fill(at.toTimeString().slice(0, 5));
    await hr.locator("[name='invite']").uncheck();
    const saved = hr.waitForResponse((res) => res.request().method() === "POST" && res.url().endsWith("/schedule"), { timeout: 10_000 });
    await hr.getByRole("button", { name: "Save schedule", exact:true }).click();
    expect((await saved).ok()).toBeTruthy();
    await expect(hr.getByText("Scheduled", { exact:true })).toBeVisible();
  }

  await schedule(new Date(Date.now() + 86_400_000));
  const context = await browser.newContext({baseURL});
  let resumedContext;
  try {
    const page = await context.newPage();
    await page.clock.install();
    await signIn(page, "Jobseeker Demo");
    await page.goto("/jobseeker/ai-interview");
    const scheduled = page.locator("article").filter({ has: page.getByText("Scheduled", {exact:true}) }).first();
    const start = scheduled.getByRole("button", { name: "Start interview" });
    await expect(start).toBeDisabled();
    await expect(scheduled.getByText("Available at the scheduled start time.")).toBeVisible();

    await schedule(new Date(Date.now() - 120_000));
    await page.reload();
    await expect(start).toBeEnabled();
    await start.click();
    const timer = page.locator(".timer");
    const answer = page.getByLabel("Your answer");
    const draft = "I track test coverage and reproduce bugs with fixtures.";
    await expect(timer).toContainText("Time remaining");
    await expect(page.getByRole("button", { name:"Previous", exact:true })).toBeDisabled();
    await answer.fill(draft);
    await page.reload();
    await page.getByRole("button", { name: "Resume interview", exact:true }).first().click();
    await expect(answer).toHaveValue(draft);
    await page.getByRole("button", { name: "Next", exact:true }).click();
    await expect(answer).toHaveValue("");
    await page.getByRole("button", { name: "Previous", exact:true }).click();
    await expect(answer).toHaveValue(draft);

    const nextDraft = draft + " I also document the results.";
    const savedDraft = page.waitForResponse((res) => res.request().method() === "PUT" && res.url().endsWith("/draft") && res.request().postData()?.includes("document the results"), { timeout: 10_000 });
    await answer.fill(nextDraft);
    expect((await savedDraft).ok()).toBeTruthy();

    resumedContext = await browser.newContext({ baseURL, storageState: await context.storageState() });
    const secondPage = await resumedContext.newPage();
    await secondPage.goto("/jobseeker/ai-interview");
    await secondPage.getByRole("button", { name: "Resume interview", exact:true }).first().click();
    await expect(secondPage.getByLabel("Your answer")).toHaveValue(nextDraft);
    await page.getByRole("button", { name: "Review submission", exact:true }).click();
    await expect(page.getByText(/Answered 1 of 5/)).toBeVisible();
    await page.clock.fastForward(6 * 60 * 1000);
    await expect(timer).toHaveText("Time remaining 0:00");
    await expect(answer).toBeDisabled();
    await expect(page.getByRole("button", { name: "Confirm submission", exact:true })).toBeDisabled();

    const review = secondPage.getByRole("button", { name: "Review submission", exact:true });
    await expect(review).toBeEnabled();
    await review.click();
    await secondPage.getByRole("button", { name: "Confirm submission", exact:true }).click();
    await expect(secondPage.getByRole("heading", { name: "AI-assisted evaluation" })).toBeVisible();
    await secondPage.goto("/jobseeker/interview-history");
    await secondPage.getByRole("button", { name: "View evaluation", exact:true }).first().click();
    await expect(secondPage.getByRole("heading", { name: "Question-wise evaluation" })).toBeVisible();
  } finally {
    await resumedContext?.close();
    await context.close();
  }
});
