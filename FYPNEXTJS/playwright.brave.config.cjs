const { defineConfig } = require("@playwright/test");
const path = require("node:path");
const base = require("./playwright.config.cjs");

const bravePath = process.env.SRA_BRAVE_PATH || (process.platform === "win32"
  ? path.join(process.env.ProgramFiles, "BraveSoftware", "Brave-Browser", "Application", "brave.exe")
  : process.platform === "darwin"
    ? "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser"
    : "/usr/bin/brave-browser");

module.exports = defineConfig({
  ...base,
  use: { ...base.use, channel: undefined, launchOptions: { executablePath: bravePath } },
});
