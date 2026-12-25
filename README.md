# AI 演示文稿

本地可运行的 React 应用：顶部进入「我的作品」或「AI 创建」。在 AI 创建里填写主题后先生成可改大纲，再一次生成全部页面。每页包含标题、3 到 5 条要点和演讲稿。改文字只更新本地内容，不会再次调用模型。生成过的作品保存在浏览器 localStorage，可从「我的作品」重新打开到幻灯片页。

没有 Anna 运行时时，生成走本地 mock，打开即可演示完整流程。接入 Anna 宿主后，可通过 `src/lib/llm.js` 中的调用点改走 `anna.llm.complete`。本地演示不需要登录，也不会消耗额度。

## 本地运行

需要 Node.js 22 或更新版本。

```bash
npm install
npm run dev
```

浏览器打开终端里给出的本地地址。开发服务监听 `0.0.0.0`。在 Anna 云端工作区里预览时，使用终端打印的端口。

生产构建：

```bash
npm run build
```

`npm run build` 会生成静态文件，并复制到 Anna App 使用的 `bundle/`。入口是 `bundle/index.html`，脚本为外部 JS。

预览构建结果：

```bash
npm run preview
```

也可以直接预览 `bundle/`：

```bash
npm run preview:bundle
```

## 演示流程

1. 打开后进入 AI 创建的「填写信息」，填写主题（必填）、受众、页数（默认 8，范围 6 到 10）和可选补充文字。
2. 在侧边栏「大纲」生成并按需修改各页标题。
3. 一次生成全部页面，进入「幻灯片」查看 16:9 预览，修改标题、要点和演讲稿，并可全屏预览。
4. 在「下载」导出 PPTX（演讲稿写入备注）和演讲稿文本。
5. 在「我的作品」查看已保存作品；点击一份作品会回到该作品的幻灯片页。没有作品时显示空状态。

## 目录

- `src/`：React 源码
- `bundle/`：给 Anna App 使用的静态产物
- `manifest.json`：静态 SPA 的 UI 声明
- `scripts/copy-bundle.mjs`：把构建结果复制到 `bundle/`
