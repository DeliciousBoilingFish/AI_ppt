import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

const apiPort = process.env.AI_PPT_API_PORT || "8765";
const apiOrigin = process.env.AI_PPT_API_ORIGIN || `http://127.0.0.1:${apiPort}`;
const python = process.env.PYTHON || "python3";

function run(command, args, extraEnv = {}) {
  return spawn(command, args, {
    stdio: "inherit",
    env: { ...process.env, ...extraEnv },
  });
}

async function waitForApi() {
  const url = `${apiOrigin}/api/health`;
  for (let i = 0; i < 50; i += 1) {
    if (api.exitCode !== null) {
      throw new Error(
        `本地 Python 接口启动失败。默认端口是 ${apiPort}。如果该端口已被占用，请设置 AI_PPT_API_PORT 后重试，不要停止占用该端口的其他进程。`,
      );
    }
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // 服务还没起来。
    }
    await delay(100);
  }
  throw new Error(`本地 Python 接口没有在 ${apiOrigin} 就绪。`);
}

const api = run(python, ["backend/app.py"], {
  AI_PPT_API_PORT: apiPort,
  AI_PPT_API_ORIGIN: apiOrigin,
});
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

web = run("npm", ["run", "dev"], {
  AI_PPT_API_PORT: apiPort,
  AI_PPT_API_ORIGIN: apiOrigin,
});
web.on("exit", (code) => {
  if (!shuttingDown) shutdown(code ?? 1);
});
