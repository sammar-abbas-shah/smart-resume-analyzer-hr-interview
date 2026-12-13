const { defineConfig } = require("@playwright/test");
const python = require("./scripts/python.cjs");
const npm = process.platform === "win32" ? "npm.cmd" : "npm";
module.exports = defineConfig({
  testDir: "./tests/web",
  workers: 1,
  timeout: 180000,
  use: {
    baseURL: "http://127.0.0.1:3107",
    channel: process.platform === "win32" ? "msedge" : undefined,
    headless: true,
    viewport: { width: 1280, height: 850 },
  },
  webServer: [
    {
      command: '"' + python + '" tests/serve_backend.py',
      url: "http://127.0.0.1:8107/api/health",
      reuseExistingServer: false,
      timeout: 120000,
    },
    {
      command: npm + " run start -- --port 3107",
      url: "http://127.0.0.1:3107",
      env: { BACKEND_URL: "http://127.0.0.1:8107" },
      reuseExistingServer: false,
      timeout: 120000,
    },
  ],
});
