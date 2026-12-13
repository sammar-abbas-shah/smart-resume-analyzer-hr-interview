const { test, expect } = require("@playwright/test");

const cvText = Buffer.from(
  "Taylor QA\nEmail: taylor@example.test\nEducation: BS Computer Science, NUST\nExperience: 2 years\nSkills: Python, SQL, React\nProjects: Resume testing.",
);
const logo = (name, color) => ({
  name,
  mimeType: "image/svg+xml",
  buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="' + color + '"/></svg>'),
});
const button = (page, name) => page.getByRole("button", { name, exact: true });
const link = (page, name) => page.getByRole("link", { name, exact: true });
const field = (page, name) => page.locator("[name='" + name + "']");
const card = (page, text) => page.locator("article").filter({ has: page.getByRole("heading", { name: text, exact: true }) });
const logIn = async (page, name) => {
  await page.goto("/");
  await button(page, name).click();
  await expect(page).toHaveURL(/\/dashboard$/);
};

async function createJob(page, title, status = "Open") {
  await page.goto("/hr/post-job");
  await field(page, "title").fill(title);
  await field(page, "description").fill("Test a recruiting site with Python and SQL.");
  await field(page, "location").fill("QA Test City");
  await field(page, "status").selectOption(status);
  await button(page, "Save job").click();
  await expect(page).toHaveURL(/\/manage-jobs$/);
  await expect(card(page, title)).toBeVisible();
}

async function withCandidate(browser, baseURL, run) {
  const ctx = await browser.newContext({ baseURL });
  try {
    const candidate = await ctx.newPage();
    await logIn(candidate, "Jobseeker Demo");
    await run(candidate);
  } finally {
    await ctx.close();
  }
}

test("sign-in errors, password validation, recruiter registration and both logo uploads", async ({ page }) => {
  await page.goto("/");
  await field(page, "email").fill("unknown@example.test");
  await field(page, "password").fill("Incorrect-Test-123");
  await button(page, "Sign in").click();
  await expect(page.locator("main").getByRole("alert")).toContainText(/invalid|incorrect/i);
  await link(page, "Sign up").click();
  await page.getByRole("link", { name: /HR \/ Recruiter/ }).click();
  await expect(field(page, "role")).toHaveValue("hr");
  await field(page, "full_name").fill("Taylor QA Recruiter");
  await field(page, "email").fill("recruiter-qa@example.test");
  await field(page, "password").fill("QA-account-123");
  await field(page, "confirm").fill("Mismatch-123");
  await field(page, "company_name").fill("QA Workshop");
  await field(page, "company_industry").fill("Testing");
  await field(page, "company_location").fill("QA City");
  await button(page, "Create account").click();
  await expect(page.locator("main").getByRole("alert")).toContainText("Passwords must match.");
  await field(page, "confirm").fill("QA-account-123");
  await field(page, "logo").setInputFiles(logo("qa-original.svg", "#123456"));
  const uploaded = page.waitForResponse((res) => res.url().endsWith("/api/auth/company-logo"));
  await button(page, "Create account").click();
  expect((await uploaded).ok()).toBeTruthy();
  await expect(page.locator("output")).not.toBeEmpty();
  await link(page, "Continue to dashboard").click();
  await expect(page).toHaveURL(/\/hr\/dashboard$/);
  const firstLogo = page.locator("main").getByRole("img", { name: "QA Workshop logo" });
  await expect(firstLogo).toBeVisible();
  const original = await page.request.get(await firstLogo.getAttribute("src"));
  expect(await original.text()).toContain("#123456");
  await page.getByText("Change company logo", { exact: true }).click();
  await page.getByLabel("Company logo (up to 5 MB)").setInputFiles(logo("qa-replacement.svg", "#654321"));
  await button(page, "Upload logo").click();
  await expect.poll(async () => {
    const src = await firstLogo.getAttribute("src");
    return (await (await page.request.get(src)).text()).includes("#654321");
  }).toBe(true);
  await page.locator("aside").getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/hr/settings");
  await expect(page).toHaveURL(/\/$/);
});

test("all recruiter demo companies and dashboard branding", async ({ page }) => {
  for (const company of ["TechLogix", "CodeWorks", "Insight Labs"]) {
    await logIn(page, company + " HR");
    await expect(page.getByRole("heading", { name: company, exact: true })).toBeVisible();
    await expect(page.locator("header").getByRole("img", { name: company + " logo" })).toBeVisible();
    await page.locator("aside").getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/$/);
  }
});

test("job editor fields, draft visibility, editing, filtering, closing and deletion", async ({ page: hr, browser, baseURL }) => {
  await logIn(hr, "TechLogix HR");
  await hr.goto("/hr/post-job");
  await field(hr, "title").fill("QA Cancelled Job");
  await link(hr, "Cancel").click();
  await expect(hr).toHaveURL(/manage-jobs$/);
  await expect(card(hr, "QA Cancelled Job")).toHaveCount(0);
  const title = "QA Lifecycle Draft";
  const updatedTitle = "QA Lifecycle Published";
  await hr.goto("/hr/post-job");
  await field(hr, "title").fill(title);
  await field(hr, "location").fill("QA Test City");
  await field(hr, "description").fill("QA tests for local site functionality.");
  await field(hr, "salary_range").fill("QA range");
  await field(hr, "deadline").fill("2030-01-10");
  await field(hr, "required_qualification").selectOption("Other");
  await field(hr, "custom_qualification").fill("QA Diploma");
  await field(hr, "required_subject").selectOption("Other");
  await field(hr, "custom_subject").fill("QA Studies");
  await field(hr, "required_age").selectOption("Custom");
  await field(hr, "custom_age").fill("25-45");
  await field(hr, "required_certifications").fill("QA Certificate, Test Certificate");
  await field(hr, "other_requirements").fill("Test project.");
  await hr.locator("input[list='Required-skills']").fill("Python, SQL, Remove Me");
  await button(hr, "Add to required skills").click();
  await button(hr, "Remove Remove Me").click();
  await hr.locator("input[list='Required-universities']").fill("NUST");
  await button(hr, "Add to required universities").click();
  await hr.getByLabel("Institution name").fill("QA Academy");
  await field(hr, "institution_reason").fill("QA policy");
  await button(hr, "Add restriction").click();
  await field(hr, "status").selectOption("Draft");
  await button(hr, "Save job").click();
  await expect(hr).toHaveURL(/manage-jobs$/);
  await expect(card(hr, title)).toBeVisible();
  await card(hr, title).getByText("Job details", { exact: true }).click();
  await expect(card(hr, title).getByText("QA Academy", { exact: true })).toBeVisible();
  await expect(card(hr, title).getByText("QA Diploma", { exact: true })).toBeVisible();
  await expect(card(hr, title).getByText("Python, SQL", { exact: true })).toBeVisible();
  await field(hr, "q").fill(title);
  await field(hr, "status").selectOption("Draft");
  await button(hr, "Search jobs").click();
  await expect(hr.locator("main article")).toHaveCount(1);
  await withCandidate(browser, baseURL, async (js) => {
    await js.goto("/jobseeker/browse-jobs");
    await field(js, "q").fill(title);
    await button(js, "Search jobs").click();
    await expect(js.getByText("No jobs match these filters.")).toBeVisible();
    await card(hr, title).getByRole("link", { name: "Edit" }).click();
    await field(hr, "title").fill(updatedTitle);
    await field(hr, "required_qualification").selectOption("Bachelor's Degree");
    await field(hr, "required_subject").selectOption("BS Computer Science");
    await field(hr, "status").selectOption("Open");
    await button(hr, "Save changes").click();
    await expect(hr).toHaveURL(/manage-jobs$/);
    await expect(card(hr, updatedTitle)).toBeVisible();
    await card(hr, updatedTitle).getByRole("link", { name: "Applicants" }).click();
    await expect(hr).toHaveURL(/all-applicants\?job=\d+/);
    await expect(hr.getByText("No applications in this view.")).toBeVisible();
    await field(js, "q").fill(updatedTitle);
    await field(js, "qualification").selectOption("Bachelor's Degree");
    await field(js, "subject").selectOption("BS Computer Science");
    await field(js, "location").fill("QA Test City");
    await button(js, "Search jobs").click();
    await expect(js.locator("main article")).toHaveCount(1);
    await expect(card(js, updatedTitle)).toBeVisible();
    await button(js, "Clear filters").click();
    await expect(field(js, "q")).toHaveValue("");
    await expect(js.locator("main article").nth(1)).toBeVisible();
    await hr.goto("/hr/manage-jobs");
    await card(hr, updatedTitle).getByRole("link", { name: "Edit" }).click();
    await expect(hr).toHaveURL(/post-job\?id=\d+/);
    await field(hr, "status").selectOption("Closed");
    await button(hr, "Save changes").click();
    await expect(hr).toHaveURL(/manage-jobs$/);
    await js.goto("/jobseeker/browse-jobs");
    await field(js, "q").fill(updatedTitle);
    await button(js, "Search jobs").click();
    await expect(js.getByText("No jobs match these filters.")).toBeVisible();
  });
  hr.once("dialog", (dialog) => dialog.dismiss());
  await card(hr, updatedTitle).getByRole("button", { name: "Delete" }).click();
  await expect(card(hr, updatedTitle)).toBeVisible();
  hr.once("dialog", (dialog) => dialog.accept());
  await card(hr, updatedTitle).getByRole("button", { name: "Delete" }).click();
  await expect(card(hr, updatedTitle)).toHaveCount(0);
  await expect(hr.locator("main").getByRole("status")).toContainText(/deleted/i);
});

test("dashboard saved CV matching, quick application, duplicate and invalid-file feedback", async ({ page: hr, browser, baseURL }) => {
  await logIn(hr, "TechLogix HR");
  const title = "QA Quick Apply";
  await createJob(hr, title);
  await withCandidate(browser, baseURL, async (js) => {
    const file = { name: "qa-saved.txt", mimeType: "text/plain", buffer: cvText };
    const fileInput = js.getByLabel("CV file (up to 10 MB)");
    await fileInput.setInputFiles({ ...file, name: "empty.txt", buffer: Buffer.alloc(0) });
    await button(js, "Upload and analyze CV").click();
    await expect(js.locator("main").getByRole("alert")).toContainText("Choose a nonempty CV");
    await fileInput.setInputFiles({ ...file, name: "too-large.txt", buffer: Buffer.alloc(10 * 1024 * 1024 + 1) });
    await button(js, "Upload and analyze CV").click();
    await expect(js.locator("main").getByRole("alert")).toContainText("up to 10 MB");
    await fileInput.setInputFiles(file);
    await button(js, "Upload and analyze CV").click();
    await expect(js.getByText(/Extracted CV records.*qa-saved.txt/)).toBeVisible();
    await field(js, "company").selectOption("TechLogix");
    const job = card(js, title);
    await job.getByText("Compare requirements", { exact: true }).click();
    await expect(job.getByText("Overall match", { exact: false }).first()).toBeVisible();
    await job.getByRole("button", { name: "Apply with saved CV" }).click();
    const report = job.getByRole("link", { name: "View application" });
    await expect(report).toBeVisible();
    await report.click();
    await button(js, "Check requirements").click();
    await expect(js.locator("main").getByRole("status")).toContainText("Requirement check complete.");
    const download = js.waitForEvent("download");
    await link(js, "Download original CV").click();
    expect((await download).suggestedFilename()).toBe("qa-saved.txt");
    await js.goto("/jobseeker/my-cv-analysis");
    await expect(js.getByRole("heading", { name: title, exact: true })).toBeVisible();
    await js.goto("/jobseeker/browse-jobs");
    await card(js, title).getByRole("link", { name: "Apply with CV" }).click();
    await js.getByLabel("CV file (up to 10 MB)").setInputFiles(file);
    await button(js, "Apply and analyze CV").click();
    await expect(js.locator("main").getByRole("alert")).toContainText(/already applied|already submitted/i);
  });
});

test("job notifications, mark read, deep link and alert preferences persist", async ({ page: hr, browser, baseURL }) => {
  await logIn(hr, "TechLogix HR");
  await withCandidate(browser, baseURL, async (js) => {
    await createJob(hr, "QA Notify Candidate");
    await js.reload();
    const panel = js.locator("section").filter({has: js.getByRole("heading", { name: /^Notifications \(/ })});
    const notice = panel.locator("article").filter({hasText: "QA Notify Candidate"}).first();
    await expect(notice).toBeVisible();
    await notice.getByRole("button", { name: "Mark as read", exact: true }).click();
    await expect(notice.getByRole("button", { name: "Mark as read" })).toHaveCount(0);
    await notice.getByRole("link", { name: "View job" }).click();
    await expect(js).toHaveURL(/upload-cv\?job=\d+/);
    await expect(field(js, "job_id").locator("option:checked")).toContainText("QA Notify Candidate");
    await js.goto("/jobseeker/dashboard");
    await expect(panel.getByRole("heading")).toBeVisible();
    if (await button(js, "Mark all as read").count()) await button(js, "Mark all as read").click();
    await expect(js.getByRole("heading", { name: "Notifications (0 unread)", exact: true })).toBeVisible();
    await js.getByText("Job match alerts", { exact: true }).click();
    await field(js, "enabled").uncheck();
    await field(js, "threshold").fill("83");
    await button(js, "Save preferences").click();
    await expect(panel.getByRole("status")).toContainText(/updated|saved|disabled/i);
    await js.reload();
    await js.getByText("Job match alerts", { exact: true }).click();
    await expect(field(js, "enabled")).not.toBeChecked();
    await expect(field(js, "threshold")).toHaveValue("83");
  });
});

test("notification bell stays available on mobile and shares read state across pages", async ({ page: hr, browser, baseURL }) => {
  await logIn(hr, "TechLogix HR");
  const title = "QA Bell Publish";
  await createJob(hr, title, "Draft");
  await withCandidate(browser, baseURL, async (candidate) => {
    await candidate.setViewportSize({ width: 360, height: 780 });
    await candidate.goto("/jobseeker/profile");
    const bell = candidate.getByRole("button", { name: /^Notifications/ });
    const inbox = candidate.getByRole("dialog", { name: "Notifications", exact: true });
    await bell.click();
    await expect(inbox).toBeVisible();
    const listed = inbox.locator("article").filter({ hasText: title });
    await expect(listed).toHaveCount(0);

    await card(hr, title).getByRole("link", { name: "Edit" }).click();
    await expect(hr).toHaveURL(/post-job\?id=\d+/);
    await field(hr, "status").selectOption("Open");
    await button(hr, "Save changes").click();
    await expect(hr).toHaveURL(/manage-jobs$/);
    await candidate.bringToFront();
    await expect(listed).toBeVisible({ timeout: 25_000 });
    await expect(bell).toHaveAccessibleName(/unread/);
    await listed.getByRole("button", { name: "Mark as read", exact: true }).click();
    await expect(listed.getByRole("button", { name: "Mark as read", exact: true })).toHaveCount(0);
    await candidate.keyboard.press("Escape");
    await expect(inbox).toBeHidden();

    await candidate.goto("/jobseeker/dashboard");
    const panel = candidate.locator("main section").filter({ has: candidate.getByRole("heading", { name: /^Notifications/ }) });
    const read = panel.locator("article").filter({ hasText: title });
    await expect(read).toBeVisible();
    await expect(read.getByRole("button", { name: "Mark as read", exact: true })).toHaveCount(0);
    await bell.click();
    if (await inbox.getByRole("button", { name: "Mark all as read", exact: true }).count())
      await inbox.getByRole("button", { name: "Mark all as read", exact: true }).click();
    await expect(bell).toHaveAccessibleName("Notifications");
    await expect(inbox.getByText("You're all caught up")).toBeVisible();
    await listed.getByRole("button", { name: "View job", exact: true }).click();
    await expect(candidate).toHaveURL(/upload-cv\?job=\d+$/);
    await expect(field(candidate, "job_id").locator("option:checked")).toContainText(title);
  });
});

test("profile settings, cancel, validation, skill management and saved fields", async ({ page }) => {
  await page.goto("/register?role=jobseeker");
  await field(page, "full_name").fill("QA Before Editing");
  await field(page, "email").fill("profile-qa@example.test");
  await field(page, "password").fill("QA-Profile-123");
  await field(page, "confirm").fill("QA-Profile-123");
  await button(page, "Create account").click();
  await link(page, "Continue to dashboard").click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/jobseeker/settings");
  await link(page, "Edit profile").click();
  await expect(page).toHaveURL(/\/jobseeker\/profile$/);
  await button(page, "Edit profile").click();
  await field(page, "full_name").fill("QA Cancelled Profile");
  await button(page, "Cancel").click();
  await expect(page.getByRole("heading", { name: "QA Cancelled Profile", exact: true })).toHaveCount(0);
  await button(page, "Edit profile").click();
  await field(page, "full_name").fill("Brave QA Profile");
  await field(page, "phone").fill("5550109");
  await field(page, "graduation_year").fill("2025");
  await field(page, "experience_years").fill("-1");
  expect(await field(page, "experience_years").evaluate((input) => input.validity.rangeUnderflow)).toBe(true);
  await field(page, "experience_years").fill("2.5");
  await field(page, "qualification").fill("Bachelor's Degree");
  await field(page, "subject").fill("BS Computer Science");
  await field(page, "university").fill("QA University");
  await field(page, "work_experience").fill("Tested full-stack software.");
  await field(page, "certifications").fill("QA Certificate, Second Certificate");
  await field(page, "projects").fill("Test Project, Browser Project");
  await page.locator("input[list='Skills']").fill("QA Automation, Remove Test Skill");
  await button(page, "Add to skills").click();
  await button(page, "Remove Remove Test Skill").click();
  await button(page, "Save profile").click();
  await expect(page.getByRole("heading", { name:"Brave QA Profile", exact:true })).toBeVisible();
  await page.reload();
  for (const text of ["5550109", "2025", "2.5", "QA University", "Tested full-stack software.", "QA Certificate, Second Certificate", "Test Project, Browser Project"]) {
    await expect(page.locator("main").getByText(text, { exact: true })).toBeVisible();
  }
  await expect(page.locator("main").getByText(/QA Automation/)).toBeVisible();
  await expect(page.locator("main").getByText(/Remove Test Skill/)).toHaveCount(0);
});

test("applicant search, status tabs, rejection, manual restore and audit trail", async ({ page, browser, baseURL }) => {
  await logIn(page, "TechLogix HR");
  const title = "QA Audit Applicant";
  await createJob(page, title);
  let applicationId;
  await withCandidate(browser, baseURL, async (candidate) => {
    await candidate.goto("/jobseeker/browse-jobs");
    await card(candidate, title).getByRole("link", { name: "Apply with CV" }).click();
    await candidate.getByLabel("CV file (up to 10 MB)").setInputFiles({
      name: "qa-audit.txt",
      mimeType: "text/plain",
      buffer: cvText,
    });
    await button(candidate, "Apply and analyze CV").click();
    await expect(candidate).toHaveURL(/report\?id=\d+/);
    applicationId = new URL(candidate.url()).searchParams.get("id");
  });
  await page.goto("/hr/report?id=" + applicationId);
  await field(page, "decision").selectOption("Rejected");
  await field(page, "reason").fill("QA rejection for manual-audit verification.");
  await button(page, "Record decision").click();
  await expect(page.locator("main").getByRole("status")).toContainText(/rejected/i);
  await page.goto("/hr/manual-audit");
  await field(page, "filter").selectOption("rejected");
  await page.getByRole("searchbox", { name: "Search candidates or jobs" }).fill(title);
  const evidence = page.getByRole("link", {name:"Audit evidence"}).first();
  await expect(evidence).toBeVisible();
  const href = await evidence.getAttribute("href");
  await evidence.click();
  await expect(page.getByRole("heading", {name:"Manual audit decision"})).toBeVisible();
  await field(page, "decision").selectOption("Eligible");
  await field(page, "reason").fill("QA restored this application after reviewing its evidence.");
  await button(page, "Record decision").click();
  await expect(page.locator("main").getByRole("status")).toContainText(/eligible/i);
  await page.getByText(/^Status history \(/).click();
  await expect(page.getByText(/QA restored this application/)).toBeVisible();
  await link(page, "Back to applications").click();
  await field(page, "filter").selectOption("restored");
  await expect(page.locator('a[href="' + href + '"]')).toBeVisible();
  await page.goto("/hr/all-applicants");
  await page.getByRole("searchbox", { name: "Search candidates or jobs" }).fill("No candidate with this QA phrase");
  await expect(page.getByText("No applications in this view.")).toBeVisible();
  await link(page.locator("nav[aria-label='Applicant status']"), "eligible").click();
  await expect(page).toHaveURL(/eligible-cvs$/);
  await expect(page.getByRole("link", { name: "View report" }).first()).toBeVisible();
});
