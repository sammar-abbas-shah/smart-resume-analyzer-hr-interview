const path = require("node:path");

module.exports = process.env.SRA_TEST_PYTHON || path.resolve(
  __dirname,
  "..",
  process.platform === "win32" ? "backend/.venv/Scripts/python.exe" : "backend/.venv/bin/python",
);
