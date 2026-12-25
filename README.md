# AI 演示文稿

基于 React 和 Vite 的演示文稿应用。填写主题后先生成可改大纲，再一次生成全部页面；随后可在幻灯片上直接改文字、调整文本框和图片框，并下载 PPTX。

打开后进入「我的作品」。顶部可切换「我的作品」和「AI 创建」。「AI 创建」下拉可进入填写信息、大纲、幻灯片、下载。每页包含标题和要点；内容页默认左侧是文字，右侧是图片区域。标题和要点可在幻灯片上直接改。幻灯片上方可插入文本框和图片，并设置选中文字的字体和字号。文字框和图片框选中后可拖动位置、拖动边角调节大小。图片可从本机上传。改文字或换图只更新本地内容，不会再次调用模型。

页数默认推荐 8 页，可填 1 页及以上，没有页数上限。选中当前幻灯片后按 Delete 可删除该页；只剩一页时会保留这一页。正在编辑文字时，Delete 只改文字。选中文本框或图片框后，按 Delete 或 Backspace 会删除该框。

## 分支

- `main`：默认分支。本地 `npm run dev` 在没有宿主模型时使用前端演示数据。作品保存在浏览器 `localStorage`。删除作品前会弹出浏览器确认框。
- `local-python-api`：本地开发分支。作品读写和演示生成走 Python 接口，默认端口 `8765`。作品写入 `backend/data/works.db`。「我的作品」删除在卡片上确认，先点「删除」，再点「确认删除」。
- `anna-release`：给 Anna 发布用的静态 SPA。`manifest.json` 声明 `ui.bundle.format` 为 `static-spa`，入口是 `bundle/index.html`。这一支不包含 Python 后端，生产路径不请求 `/api`。删除同样在作品卡片上确认。作品保存在浏览器 `localStorage`。

## 模型来源

- 在 Anna 里打开、并且宿主提供模型接口时，大纲和整份幻灯片由宿主模型生成。应用不自带、也不读取外部模型 Key。
- `main` 和 `anna-release` 在本地打开、没有宿主模型时，生成使用前端演示数据。
- `local-python-api` 在本地开发、没有宿主模型时，生成由 Python 接口返回演示数据。`npm run build` 之后的静态页改回浏览器存储和前端演示数据，不再依赖这条开发服务。

大纲每次生成调用一次。整份幻灯片尽量一次调用完成。本地演示不需要登录，也不会消耗额度。

## 本地运行

需要 Node.js。`local-python-api` 还需要 Python 3。

当前默认分支 `main`：

```bash
npm install
npm run dev
```

浏览器打开终端里给出的本地地址。开发服务监听 `0.0.0.0`。

`local-python-api` 上同时启动 Python 服务和前端：

```bash
git checkout local-python-api
npm install
npm run dev:all
```

Python 接口默认在 `http://127.0.0.1:8765`，前端会把 `/api` 代理到这个地址。作品数据写在 `backend/data/works.db`。如果 `8765` 已被占用，启动会报错并退出；设置 `AI_PPT_API_PORT` 换一个端口后重试。只跑前端、不启动 Python 时，作品列表和生成会失败。

也可以分开启动：

```bash
python3 backend/app.py
npm run dev
```

生产构建：

```bash
npm run build
```

`npm run build` 会生成静态文件，并复制到 `bundle/`。入口是 `bundle/index.html`，脚本为外部 JS。

预览构建结果：

```bash
npm run preview
```

也可以直接预览 `bundle/`：

```bash
npm run preview:bundle
```

`anna-release` 按同样方式构建，产物给 Anna 的静态页面使用：

```bash
git checkout anna-release
npm install
npm run build
```

## 本地接口

仅 `local-python-api` 提供：

- `GET /api/health`：检查服务
- `GET /api/works`：作品列表
- `GET /api/works/:id`：读取单个作品
- `PUT /api/works/:id` 或 `POST /api/works`：保存作品
- `DELETE /api/works/:id`：删除作品
- `POST /api/outline`：生成大纲
- `POST /api/deck`：生成幻灯片

没有宿主模型时，大纲和幻灯片返回演示数据。

## 演示流程

1. 打开后进入「我的作品」。点「新建一份」或顶部「AI 创建」后，进入「填写信息」，填写主题（必填）、受众、页数（推荐 8，可填 1 页及以上）和可选补充文字。可用顶部「AI 创建」下拉切换填写信息、大纲、幻灯片、下载；当前步骤会标出。
2. 生成大纲。生成中会显示进度；失败后可以重试。大纲的标题和本页意图都可以改。
3. 一次生成全部页面，进入「幻灯片」。左侧用各页缩小图切换，列表可用滚轮或拖动滚动条。选中某一页后按 Delete 可删除该页；只剩一页时不能删光。删除后主画布切到相邻页。正在编辑文字时，Delete 只改文字。幻灯片左右箭头可翻页。当前幻灯片有最小宽度和高度，窗口不够时页面可以滚动。幻灯片上方有工具栏，可插入文本框、插入图片，并设置选中文字的字体和字号。内容页文字在左、图片在右。平时文字框和图片框都没有线框；单击后显示线框，选中后可拖到幻灯片上的位置，也可拖动边角调节大小；按 Delete 可删除选中的框。双击文字框可改文字。图片框内会提示这页适合什么图，单击选中后再点一次可上传本地图片。工具栏里可点「放映」。放映时只显示当前页，可用箭头、方向键或点击翻页；按 Esc 或「退出放映」回到编辑。放映时不能改文字、拖动或上传图片。失败后可以重试。
4. 在「下载」查看作品名称、受众和页数，再导出 PPTX。导出内容按幻灯片上的位置、大小、字体和字号排版，并包含新插入的文本框和图片；已删除的框不会出现。点「返回幻灯片」回到编辑页。
5. 在「我的作品」查看已保存作品；右上角「新建一份」会进入 AI 创建的填写信息。点击一份作品会回到该作品的幻灯片页。每份作品可删除。`main` 删除前会弹出浏览器确认框；`local-python-api` 和 `anna-release` 点删除后会在卡片上确认。删掉后刷新也不会再出现。没有作品时显示空状态。

## 目录

- `src/`：React 源码
- `src/lib/llm.js`：大纲与整份生成入口。有宿主模型时走平台；`main` 和 `anna-release` 在没有宿主模型时走前端演示数据；`local-python-api` 的本地开发走 Python 接口
- `src/lib/anna.js`：连接 Anna 运行时
- `src/lib/works.js`：作品读写。`main` 和 `anna-release` 使用浏览器 `localStorage`；`local-python-api` 在本地开发时走 Python 接口
- `backend/`：仅存在于 `local-python-api`。本地 Python 服务，SQLite 保存作品，无宿主模型时返回演示数据
- `bundle/`：静态产物。`anna-release` 用它作为 Anna 的静态 SPA
- `manifest.json`：静态 SPA 的 UI 声明
- `scripts/copy-bundle.mjs`：把构建结果复制到 `bundle/`
- `scripts/dev-all.mjs`：仅存在于 `local-python-api`，同时启动 Python 服务和前端

## 后续改进

- 还没加入初始 PPT 模板。
- 工具栏还要补充。目前只有插入文本框、插入图片、字体、字号和放映。
- 本地生成仍是 mock：`main` 和 `anna-release` 用前端演示数据，`local-python-api` 的开发接口也返回同类演示数据。
- 生产环境在宿主里打开时走宿主模型。没有宿主模型时，静态页仍走前端演示数据。
- `anna-release` 的作品保存在浏览器 `localStorage`。
- 图片只能从本机上传，生成过程不会配图。
- 大纲生成后不能增删页；幻灯片生成后可以删页，不能再插入新页。
- 编辑没有撤销。
