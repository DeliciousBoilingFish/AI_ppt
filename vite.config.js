import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: "./",
  server: {
    host: "0.0.0.0",
    watch: {
      ignored: ["**/bundle/**", "**/dist/**"],
    },
  },
  optimizeDeps: {
    // bundle/ 是给 Anna 的生产产物，不是开发入口。默认会扫描全部 HTML，
    // 其中 pptxgenjs 打包后的 require("https") 会让依赖预构建失败。
    entries: ["index.html", "!bundle/**", "!dist/**"],
  },
  build: {
    outDir: "dist",
    assetsDir: "assets",
    sourcemap: false,
    modulePreload: false,
  },
});
