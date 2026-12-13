const { test, expect } = require("@playwright/test");
const cv = Buffer.from(
  "Test Candidate\napplicant@example.test\nEducation\nBS Computer Science, NUST, 2024\nExperience\n2 years Python development\nSkills\nPython, SQL, React, Git\nProjects\nResume parser\nLanguages\nEnglish",
);
async function demo(page, name) {
  await page.goto("/");
  await page.getByRole("button", { name, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    /Dashboard|Applicant Home/,
  );
}
async function routes(page, role, paths) {
  for (const path of paths.split(" ")) {
    await page.goto("/" + role + "/" + path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText("Loading…", { exact: true })).toHaveCount(0);
    await expect(page.locator("main").getByRole("alert")).toHaveCount(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
  }
}
test("workspace routes, guards and mobile navigation", async ({
  page,
  browser,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/hr/manage-jobs");
  await expect(page).toHaveURL(/\/$/);
  await demo(page, "TechLogix HR");
  await routes(
    page,
    "hr",
    "dashboard post-job manage-jobs all-applicants cv-analyzer eligible-cvs rejected-cvs pending-review manual-audit ai-interviews interview-results settings",
  );
  await page.goto("/hr/manual-audit");
  await page.getByRole("link", { name: "Audit evidence" }).first().click();
  await expect(
    page.getByRole("heading", { name: "Manual audit decision" }),
  ).toBeVisible();
  await page.goto("/jobseeker/profile");
  await expect(page).toHaveURL(/\/hr\/dashboard$/);
  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    baseURL: "http://127.0.0.1:3107",
  });
  try {
    const p = await mobile.newPage();
    p.on("pageerror", (e) => errors.push(e.message));
    await demo(p, "Jobseeker Demo");
    await routes(
      p,
      "jobseeker",
      "dashboard browse-jobs my-applications upload-cv my-cv-analysis ai-interview interview-history profile settings",
    );
    await p.getByRole("button", { name: "Open navigation" }).click();
    await p
      .getByRole("dialog")
      .getByRole("link", { name: "Browse Jobs" })
      .click();
    await expect(p).toHaveURL(/browse-jobs$/);
    await p.goto("/hr/manage-jobs");
    await expect(p).toHaveURL(/\/jobseeker\/dashboard$/);
  } finally {
    await mobile.close();
  }
  expect(errors).toEqual([]);
});
test("post a job, apply, review, interview and record the decision", async ({
  browser,
  page: hr,
}) => {
  await demo(hr, "TechLogix HR");
  await hr.goto("/hr/post-job");
  const title = "Web workflow verification";
  await hr.getByLabel("Job title", { exact: true }).fill(title);
  await hr
    .getByLabel("Job description")
    .fill("Build web applications with Python and SQL.");
  await hr.getByRole("button", { name: "Save job", exact: true }).click();
  await expect(hr).toHaveURL(/manage-jobs$/);
  await expect(hr.getByRole("heading", { name: title })).toBeVisible();
  const ctx = await browser.newContext({ baseURL: "http://127.0.0.1:3107" });
  try {
    const js = await ctx.newPage();
    await demo(js, "Jobseeker Demo");
    const file = { name: "test.txt", mimeType: "text/plain", buffer: cv };
    await js.getByLabel("CV file (up to 10 MB)").setInputFiles(file);
    await js.getByRole("button", { name: "Upload and analyze CV" }).click();
    await expect(js.getByText(/Extracted CV records · test.txt/)).toBeVisible();
    await js.goto("/jobseeker/browse-jobs");
    await js
      .locator("article")
      .filter({ has: js.getByRole("heading", { name: title }) })
      .getByRole("link", { name: "Apply with CV" })
      .click();
    await js.getByLabel("CV file (up to 10 MB)").setInputFiles(file);
    await js.getByRole("button", { name: "Apply and analyze CV" }).click();
    await expect(
      js.getByRole("heading", { name: "Request a correction" }),
    ).toBeVisible();
    const id = new URL(js.url()).searchParams.get("id");
    await js
      .getByLabel("What should HR check")
      .fill("Please verify my extracted skills.");
    await js.getByRole("button", { name: "Send correction request" }).click();
    await expect(js.getByRole("status")).toContainText("sent");
    await hr.getByRole("button", { name: /^Notifications/ }).click();
    const recruiterInbox = hr.getByRole("dialog", { name: "Notifications", exact: true });
    const correction = recruiterInbox.locator("article").filter({ hasText: "CV correction requested" }).filter({ hasText: title });
    await correction.getByRole("button", { name: "View application" }).click();
    await expect(hr).toHaveURL(new RegExp("/hr/report\\?id=" + id + "$"));
    const downloaded = await hr.request.get("/api/applications/" + id + "/cv");
    expect(downloaded.status()).toBe(200);
    expect((await downloaded.body()).equals(cv)).toBeTruthy();
    await hr
      .getByLabel("Review note", { exact: true })
      .fill("Verified against uploaded CV.");
    await Promise.all([
      hr.waitForResponse(
        (r) => r.url().endsWith("/correct") && r.status() === 200,
      ),
      hr.getByRole("button", { name: "Save correction and reanalyze" }).click(),
    ]);
    await hr
      .getByLabel("Review reason")
      .fill("Manually verified against original CV.");
    await hr
      .getByRole("button", { name: "Record decision", exact: true })
      .click();
    await hr.getByRole("link", { name: "Configure interview" }).click();
    await hr.getByRole("button", { name: "Generate questions" }).click();
    await expect(
      hr.getByRole("heading", { name: "Generated questions preview" }),
    ).toBeVisible();
    const startTime = new Date(Date.now() - 120_000);
    await hr.getByLabel("Date", { exact: true }).fill(startTime.toLocaleDateString("sv-SE"));
    await hr.getByLabel("Time", { exact: true }).fill(startTime.toTimeString().slice(0, 5));
    await hr.getByRole("button", { name: "Save schedule" }).click();
    await expect(hr.getByText("Invited", { exact: true })).toBeVisible();
    await js.getByRole("button", { name: /^Notifications/ }).click();
    const candidateInbox = js.getByRole("dialog", { name: "Notifications", exact: true });
    await expect(candidateInbox.locator("article").filter({ hasText: "Application decision" }).filter({ hasText: title })).toBeVisible();
    const invite = candidateInbox.locator("article").filter({ hasText: "Interview invitation" }).filter({ hasText: title });
    await invite.getByRole("button", { name: "View interview" }).click();
    await expect(js).toHaveURL(/\/jobseeker\/ai-interview\?interview=\d+$/);
    await js
      .locator("article")
      .filter({ has: js.getByRole("heading", { name: title }) })
      .getByRole("button", { name: "Start interview" })
      .click();
    for (let i = 0; i < 5; i++) {
      await js
        .getByLabel("Your answer")
        .fill(
          "I test Python and SQL changes with representative data and document the results.",
        );
      if (i < 4)
        await js.getByRole("button", { name: "Next", exact: true }).click();
    }
    await js.getByRole("button", { name: "Review submission" }).click();
    await js.getByRole("button", { name: "Confirm submission" }).click();
    await expect(
      js.getByRole("heading", { name: "AI-assisted evaluation" }),
    ).toBeVisible();
    await hr.getByRole("button", { name: /^Notifications/ }).click();
    const completed = recruiterInbox.locator("article").filter({ hasText: "Interview submitted" }).filter({ hasText: title });
    await completed.getByRole("button", { name: "View interview" }).click();
    await expect(hr).toHaveURL(/\/hr\/interview-results\?interview=\d+$/);
    await hr
      .locator("article")
      .filter({ has: hr.getByRole("heading", { name: title }) })
      .getByRole("button", { name: "View evaluation" })
      .click();
    await hr
      .getByLabel("Note", { exact: true })
      .fill("Completed project demonstration.");
    await hr.getByRole("button", { name: "Record interview decision" }).click();
    await expect(hr.getByRole("status")).toContainText("Approved");
    await js.getByRole("button", { name: /^Notifications/ }).click();
    await expect(candidateInbox.locator("article").filter({ hasText: "Interview decision" }).filter({ hasText: title })).toContainText("Approved");
  } finally {
    await ctx.close();
  }
});
