const { spawnSync } = require("node:child_process");
const python = require("./python.cjs");

const result = spawnSync(python, ["tests/serve_backend.py", "--api-tests"], { stdio: "inherit" });
if (result.error) console.error(result.error.message);
process.exitCode = result.status ?? 1;
