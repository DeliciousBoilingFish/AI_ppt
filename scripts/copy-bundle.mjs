import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";

const distDir = "dist";
const bundleDir = "bundle";

if (!existsSync(distDir)) {
  throw new Error("dist/ 不存在，请先完成 vite build。");
}

rmSync(bundleDir, { recursive: true, force: true });
mkdirSync(bundleDir, { recursive: true });
cpSync(distDir, bundleDir, { recursive: true });

function walk(dir, files = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, files);
    else files.push(path);
  }
  return files;
}

const htmlFiles = walk(bundleDir).filter((file) => file.endsWith(".html"));
for (const file of htmlFiles) {
  const html = readFileSync(file, "utf8");
  if (/<script(?![^>]*\bsrc=)/i.test(html)) {
    throw new Error(`${file} 含有内联 script，Anna bundle 需要外部 JS。`);
  }
}

console.log(`已复制静态产物到 ${bundleDir}/`);
