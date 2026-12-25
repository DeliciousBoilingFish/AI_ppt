import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

const apiPort = process.env.AI_PPT_API_PORT || "8000";
const python = process.env.PYTHON || "python3";

function run(command, args, extraEnv = {}) {
  return spawn(command, args, {
    stdio: "inherit",
    env: { ...process.env, ...extraEnv },
  });
}

async function waitForApi() {
  const url = `http://127.0.0.1:${apiPort}/api/health`;
  for (let i = 0; i < 50; i += 1) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // 服务还没起来。
    }
    await delay(100);
  }
  throw new Error(`本地 Python 接口没有在 http://127.0.0.1:${apiPort} 就绪。`);
}

const api = run(python, ["backend/app.py"], { AI_PPT_API_PORT: apiPort });
let web = null;
let shuttingDown = false;

function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  if (web && !web.killed) web.kill("SIGTERM");
  if (!api.killed) api.kill("SIGTERM");
  process.exit(code);
}

api.on("exit", (code) => {
  if (!shuttingDown) {
    console.error("本地 Python 接口已退出。");
    shutdown(code ?? 1);
  }
});

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

try {
  await waitForApi();
} catch (error) {
  console.error(error.message);
  shutdown(1);
}

web = run("npm", ["run", "dev"]);
web.on("exit", (code) => {
  if (!shuttingDown) shutdown(code ?? 1);
});
