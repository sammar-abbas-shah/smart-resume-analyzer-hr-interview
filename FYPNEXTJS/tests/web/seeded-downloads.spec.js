const { test, expect } = require("@playwright/test");
const { readFile } = require("node:fs/promises");

test("downloads synthetic seeded CVs and enforces jobseeker ownership", async ({ page, browser, baseURL }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "TechLogix HR", exact: true }).click();
  await expect(page).toHaveURL(/\/hr\/dashboard$/);
  const recruiterResponse = await page.request.get("/api/applications/hr");
  expect(recruiterResponse.ok()).toBeTruthy();
  const { applications } = await recruiterResponse.json();

  const context = await browser.newContext({ baseURL });
  try {
    const candidate = await context.newPage();
    await candidate.goto("/");
    await candidate.getByRole("button", { name: "Jobseeker Demo", exact: true }).click();
    await expect(candidate).toHaveURL(/\/jobseeker\/dashboard$/);
    const { user } = await (await candidate.request.get("/api/auth/me")).json();

    const own = applications.find((item) => item.candidate_id === user.id && item.cv_filename === "Demo_Applicant_One_CV.txt");
    const other = applications.find((item) => item.candidate_id !== user.id && item.cv_filename === "Demo_Applicant_Two_CV.txt");
    expect(own).toBeDefined();
    expect(other).toBeDefined();

    await page.goto("/hr/report?id=" + own.id);
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("link", { name: "Download original CV" }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe("Demo_Applicant_One_CV.txt");
    expect(await readFile(await download.path(), "utf8")).toContain("candidate.one@example.test");

    const ownDownload = await candidate.request.get("/api/applications/" + own.id + "/cv");
    expect(ownDownload.status()).toBe(200);
    expect(await ownDownload.text()).toContain("candidate.one@example.test");
    const otherDownload = await candidate.request.get("/api/applications/" + other.id + "/cv");
    expect(otherDownload.status()).toBe(403);
  } finally {
    await context.close();
  }
});
