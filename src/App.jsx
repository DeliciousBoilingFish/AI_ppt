import { useEffect, useMemo, useRef, useState } from "react";
import PresentOverlay from "./components/PresentOverlay.jsx";
import SlideCanvas from "./components/SlideCanvas.jsx";
import { connectAnnaRuntime } from "./lib/anna.js";
import { downloadPptx, downloadSpeakerNotes } from "./lib/exportDeck.js";
import { clampPageCount } from "./lib/json.js";
import { generateDeck, generateOutline, resolveActiveProvider } from "./lib/llm.js";
import { createWorkId, loadWorks, saveWork } from "./lib/works.js";

const VIEWS = {
  WORKS: "works",
  CREATE: "create",
};

const CREATE_STEPS = [
  { id: "form", label: "填写信息" },
  { id: "outline", label: "大纲" },
  { id: "slides", label: "幻灯片" },
  { id: "download", label: "下载" },
];

function formatTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("zh-CN", { hour12: false });
}

function outlineReady(outline) {
  return outline.length > 0 && outline.every((item) => String(item.title || "").trim());
}

export default function App() {
  const [view, setView] = useState(VIEWS.CREATE);
  const [createStep, setCreateStep] = useState("form");
  const [topic, setTopic] = useState("");
  const [audience, setAudience] = useState("");
  const [pageCount, setPageCount] = useState(8);
  const [extra, setExtra] = useState("");
  const [outline, setOutline] = useState([]);
  const [pages, setPages] = useState([]);
  const [active, setActive] = useState(0);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [failedKind, setFailedKind] = useState("");
  const [provider, setProvider] = useState("mock");
  const [presenting, setPresenting] = useState(false);
  const [works, setWorks] = useState(() => loadWorks());
  const [currentWorkId, setCurrentWorkId] = useState("");
  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const createMenuRef = useRef(null);

  useEffect(() => {
    connectAnnaRuntime().then(() => resolveActiveProvider().then(setProvider));
  }, []);

  useEffect(() => {
    if (!createMenuOpen) return undefined;
    function onPointerDown(event) {
      if (!createMenuRef.current?.contains(event.target)) setCreateMenuOpen(false);
    }
    function onKey(event) {
      if (event.key === "Escape") setCreateMenuOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [createMenuOpen]);

  const current = pages[active];
  const generating = Boolean(busy);
  const canGenerateOutline = topic.trim().length > 0 && !generating;
  const hasOutline = outline.length > 0;
  const hasPages = pages.length > 0;
  const canGenerateDeck = outlineReady(outline) && !generating;

  const brief = useMemo(
    () => ({
      topic: topic.trim(),
      audience: audience.trim(),
      extra: extra.trim(),
      pageCount: clampPageCount(pageCount),
    }),
    [topic, audience, extra, pageCount],
  );

  function persistCurrentWork(nextPages = pages, nextOutline = outline) {
    if (!currentWorkId || nextPages.length === 0) return works;
    const existing = works.find((item) => item.id === currentWorkId);
    const saved = saveWork({
      id: currentWorkId,
      topic: brief.topic || topic.trim() || existing?.topic || "未命名作品",
      audience: brief.audience,
      extra: brief.extra,
      pageCount: brief.pageCount,
      outline: nextOutline,
      pages: nextPages,
      createdAt: existing?.createdAt || new Date().toISOString(),
    });
    setWorks(saved);
    return saved;
  }

  useEffect(() => {
    if (!currentWorkId || pages.length === 0) return;
    persistCurrentWork(pages, outline);
  }, [pages, outline, topic, audience, extra, pageCount, currentWorkId]);

  function stepEnabled(stepId) {
    if (stepId === "form") return true;
    if (stepId === "outline") return hasOutline;
    return hasPages;
  }

  function openCreate(step = "form") {
    setView(VIEWS.CREATE);
    setCreateStep(stepEnabled(step) ? step : "form");
    setCreateMenuOpen(false);
    setError("");
  }

  function startNewWork() {
    resetDraft();
    openCreate("form");
  }

  function resetDraft() {
    setTopic("");
    setAudience("");
    setPageCount(8);
    setExtra("");
    setOutline([]);
    setPages([]);
    setActive(0);
    setCurrentWorkId("");
    setCreateStep("form");
    setError("");
    setFailedKind("");
    setBusy("");
  }

  async function onCreateOutline(event) {
    event?.preventDefault?.();
    if (!brief.topic) {
      setError("请填写主题。");
      setFailedKind("");
      return;
    }
    setError("");
    setFailedKind("");
    setBusy("正在生成大纲…");
    setView(VIEWS.CREATE);
    setCreateStep("form");
    try {
      const next = await generateOutline(brief);
      setOutline(next);
      setPages([]);
      setActive(0);
      setCreateStep("outline");
    } catch (err) {
      setError(err.message || "大纲生成失败。");
      setFailedKind("outline");
    } finally {
      setBusy("");
    }
  }

  async function onCreateDeck() {
    if (!outlineReady(outline)) {
      setError("请先补全每一页的大纲标题。");
      return;
    }
    setError("");
    setFailedKind("");
    setBusy("正在生成全部页面…");
    setCreateStep("outline");
    try {
      const next = await generateDeck({ ...brief, outline });
      const workId = currentWorkId || createWorkId();
      const existing = works.find((item) => item.id === workId);
      const saved = saveWork({
        id: workId,
        topic: brief.topic,
        audience: brief.audience,
        extra: brief.extra,
        pageCount: brief.pageCount,
        outline,
        pages: next,
        createdAt: existing?.createdAt || new Date().toISOString(),
      });
      setCurrentWorkId(workId);
      setWorks(saved);
      setPages(next);
      setActive(0);
      setCreateStep("slides");
    } catch (err) {
      setError(err.message || "整份生成失败。");
      setFailedKind("deck");
    } finally {
      setBusy("");
    }
  }

  function updateOutlineItem(index, patch) {
    setOutline((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  function updatePage(patch) {
    setPages((prev) => prev.map((page, i) => (i === active ? { ...page, ...patch } : page)));
  }

  function updateBullet(bulletIndex, value) {
    const bullets = [...(current?.bullets || [])];
    bullets[bulletIndex] = value;
    updatePage({ bullets });
  }

  function openWork(work) {
    setTopic(work.topic || "");
    setAudience(work.audience || "");
    setPageCount(work.pageCount || 8);
    setExtra(work.extra || "");
    setOutline(Array.isArray(work.outline) ? work.outline : []);
    setPages(Array.isArray(work.pages) ? work.pages : []);
    setActive(0);
    setCurrentWorkId(work.id);
    setError("");
    setFailedKind("");
    setView(VIEWS.CREATE);
    setCreateStep(Array.isArray(work.pages) && work.pages.length > 0 ? "slides" : "outline");
  }

  async function enterPresent() {
    setPresenting(true);
    try {
      await document.documentElement.requestFullscreen?.();
    } catch {
      // 宿主未授予全屏权限时，仍使用铺满窗口的预览层。
    }
  }

  async function exitPresent() {
    setPresenting(false);
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        // ignore
      }
    }
  }

  return (
    <div className="min-h-screen">
      <header className="border-b border-stone-200 bg-[#fbfaf7]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div>
            <p className="text-xs tracking-[0.2em] text-[#c4a46a]">AI PPT</p>
            <h1 className="text-xl font-semibold">AI 演示文稿</h1>
          </div>

          <nav className="flex items-center gap-1" aria-label="主导航">
            <button
              type="button"
              className={`rounded-lg px-3 py-2 text-sm ${
                view === VIEWS.WORKS ? "bg-stone-900 text-white" : "text-stone-700 hover:bg-stone-100"
              }`}
              onClick={() => {
                setWorks(loadWorks());
                setView(VIEWS.WORKS);
                setCreateMenuOpen(false);
                setError("");
              }}
            >
              我的作品
            </button>
            <div className="relative" ref={createMenuRef}>
              <button
                type="button"
                className={`rounded-lg px-3 py-2 text-sm ${
                  view === VIEWS.CREATE ? "bg-stone-900 text-white" : "text-stone-700 hover:bg-stone-100"
                }`}
                aria-expanded={createMenuOpen}
                aria-haspopup="menu"
                onClick={() => {
                  setView(VIEWS.CREATE);
                  setCreateMenuOpen((open) => !open);
                  setError("");
                }}
              >
                AI 创建
                <span className="ml-1 text-xs opacity-70">▾</span>
              </button>
              {createMenuOpen ? (
                <div
                  className="absolute right-0 z-20 mt-2 min-w-40 rounded-xl border border-stone-200 bg-white p-1 shadow-lg"
                  role="menu"
                >
                  {CREATE_STEPS.map((step) => {
                    const enabled = stepEnabled(step.id) && !generating;
                    const selected = view === VIEWS.CREATE && createStep === step.id;
                    return (
                      <button
                        key={step.id}
                        type="button"
                        role="menuitem"
                        disabled={!enabled}
                        onClick={() => enabled && openCreate(step.id)}
                        className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm ${
                          selected
                            ? "bg-stone-900 text-white"
                            : enabled
                              ? "text-stone-700 hover:bg-stone-100"
                              : "cursor-not-allowed text-stone-400"
                        }`}
                      >
                        <span>{step.label}</span>
                        {selected ? <span className="text-xs text-[#c4a46a]">当前</span> : null}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          </nav>

          <p className="text-sm text-stone-500">
            {provider === "anna" ? "平台模型" : "本地演示生成"}
          </p>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-6">
        {generating ? (
          <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            {busy}完成后会自动进入下一步。
          </div>
        ) : null}

        {error ? (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            <p>{error}</p>
            {failedKind === "outline" ? (
              <button
                type="button"
                className="rounded-lg bg-stone-900 px-3 py-1.5 text-white"
                onClick={() => onCreateOutline()}
                disabled={generating}
              >
                重试生成大纲
              </button>
            ) : null}
            {failedKind === "deck" ? (
              <button
                type="button"
                className="rounded-lg bg-stone-900 px-3 py-1.5 text-white"
                onClick={onCreateDeck}
                disabled={generating}
              >
                重试生成全部页面
              </button>
            ) : null}
          </div>
        ) : null}

        {view === VIEWS.WORKS ? (
          <section>
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">我的作品</h2>
                <p className="mt-1 text-sm text-stone-500">生成过的演示会保存在本机浏览器里。</p>
              </div>
              <button
                type="button"
                className="rounded-lg bg-stone-900 px-4 py-2 text-sm text-white"
                onClick={startNewWork}
              >
                新建一份
              </button>
            </div>

            {works.length === 0 ? (
              <div className="rounded-2xl bg-white px-6 py-16 text-center shadow-sm">
                <p className="text-base font-medium">还没有作品</p>
                <p className="mt-2 text-sm text-stone-500">完成一次幻灯片生成后，作品会出现在这里。</p>
                <button
                  type="button"
                  className="mt-6 rounded-lg bg-stone-900 px-4 py-2 text-sm text-white"
                  onClick={startNewWork}
                >
                  开始创建
                </button>
              </div>
            ) : (
              <ul className="grid gap-3 md:grid-cols-2">
                {works.map((work) => (
                  <li key={work.id}>
                    <button
                      type="button"
                      className="w-full rounded-2xl border border-stone-200 bg-white p-5 text-left shadow-sm hover:border-[#c4a46a]"
                      onClick={() => openWork(work)}
                    >
                      <p className="text-xs tracking-[0.16em] text-[#c4a46a]">作品</p>
                      <h3 className="mt-2 text-lg font-semibold">{work.topic || "未命名作品"}</h3>
                      <p className="mt-2 text-sm text-stone-500">
                        {work.audience ? `面向 ${work.audience}` : "未指定受众"}
                        {work.pages?.length ? ` · ${work.pages.length} 页` : ""}
                      </p>
                      <p className="mt-3 text-xs text-stone-400">{formatTime(work.updatedAt || work.createdAt)}</p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : (
          <div>
              {createStep === "form" ? (
                <form onSubmit={onCreateOutline} className="rounded-2xl bg-white p-6 shadow-sm">
                  <h2 className="text-lg font-semibold">填写演示信息</h2>
                  <p className="mt-1 text-sm text-stone-500">先出可改大纲，确认后再一次生成全部页面。</p>

                  <label className="mt-5 block text-sm font-medium">
                    主题 <span className="text-red-600">*</span>
                    <input
                      className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2"
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                      placeholder="例如：城市夜间公共交通优化"
                      required
                      disabled={generating}
                    />
                  </label>

                  <label className="mt-4 block text-sm font-medium">
                    受众
                    <input
                      className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2"
                      value={audience}
                      onChange={(e) => setAudience(e.target.value)}
                      placeholder="例如：市政交通部门"
                      disabled={generating}
                    />
                  </label>

                  <label className="mt-4 block text-sm font-medium">
                    页数（6 到 10，默认 8）
                    <input
                      type="number"
                      min="6"
                      max="10"
                      className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2"
                      value={pageCount}
                      onChange={(e) => setPageCount(e.target.value)}
                      disabled={generating}
                    />
                  </label>

                  <label className="mt-4 block text-sm font-medium">
                    补充文字（可选）
                    <textarea
                      className="mt-1 min-h-28 w-full rounded-lg border border-stone-300 px-3 py-2"
                      value={extra}
                      onChange={(e) => setExtra(e.target.value)}
                      placeholder="可粘贴背景、数据或希望强调的观点"
                      disabled={generating}
                    />
                  </label>

                  <button
                    type="submit"
                    disabled={!canGenerateOutline}
                    className="mt-6 rounded-lg bg-stone-900 px-4 py-2 text-white disabled:opacity-50"
                  >
                    {busy || (failedKind === "outline" ? "重试生成大纲" : "生成大纲")}
                  </button>
                </form>
              ) : null}

              {createStep === "outline" ? (
                <section className="rounded-2xl bg-white p-6 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-semibold">确认大纲</h2>
                      <p className="text-sm text-stone-500">可改每页标题和意图。生成整份后，改文字不会再次调用模型。</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
                        onClick={() => onCreateOutline()}
                        disabled={generating || !brief.topic}
                      >
                        重新生成大纲
                      </button>
                      <button
                        type="button"
                        className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
                        onClick={() => setCreateStep("form")}
                        disabled={generating}
                      >
                        返回修改信息
                      </button>
                      <button
                        type="button"
                        disabled={!canGenerateDeck}
                        className="rounded-lg bg-stone-900 px-4 py-2 text-sm text-white disabled:opacity-50"
                        onClick={onCreateDeck}
                      >
                        {busy || (failedKind === "deck" ? "重试生成全部页面" : hasPages ? "按当前大纲重新生成" : "生成全部页面")}
                      </button>
                    </div>
                  </div>

                  {hasOutline ? (
                    <ol className="mt-5 space-y-3">
                      {outline.map((item, index) => (
                        <li key={index} className="rounded-xl border border-stone-200 p-3">
                          <p className="text-xs text-stone-500">
                            第 {index + 1} 页{index === 0 ? " · 标题页" : ""}
                          </p>
                          <label className="mt-2 block text-sm font-medium">
                            标题
                            <input
                              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2"
                              value={item.title}
                              onChange={(e) => updateOutlineItem(index, { title: e.target.value })}
                              disabled={generating}
                            />
                          </label>
                          <label className="mt-2 block text-sm font-medium">
                            本页意图
                            <input
                              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2"
                              value={item.intent || ""}
                              onChange={(e) => updateOutlineItem(index, { intent: e.target.value })}
                              disabled={generating}
                            />
                          </label>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <div className="mt-6">
                      <p className="text-sm text-stone-500">请先填写信息并生成大纲。</p>
                      <button
                        type="button"
                        className="mt-4 rounded-lg bg-stone-900 px-4 py-2 text-sm text-white"
                        onClick={() => setCreateStep("form")}
                      >
                        去填写信息
                      </button>
                    </div>
                  )}
                </section>
              ) : null}

              {createStep === "slides" && current ? (
                <section className="grid gap-4 xl:grid-cols-[200px_minmax(0,1fr)]">
                  <aside className="rounded-2xl bg-white p-3 shadow-sm">
                    <p className="px-2 pb-2 text-xs tracking-wide text-stone-500">页面</p>
                    <div className="flex flex-col gap-1">
                      {pages.map((page, index) => (
                        <button
                          key={index}
                          type="button"
                          onClick={() => setActive(index)}
                          className={`rounded-lg px-3 py-2 text-left text-sm ${
                            index === active ? "bg-stone-900 text-white" : "hover:bg-stone-100"
                          }`}
                        >
                          <span className="block text-xs opacity-70">第 {index + 1} 页</span>
                          {page.title}
                        </button>
                      ))}
                    </div>
                  </aside>

                  <div className="space-y-4">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                        onClick={() => setCreateStep("outline")}
                      >
                        返回大纲
                      </button>
                      <button
                        type="button"
                        className="rounded-lg bg-stone-900 px-3 py-2 text-sm text-white"
                        onClick={enterPresent}
                      >
                        全屏预览
                      </button>
                      <button
                        type="button"
                        className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                        onClick={() => setCreateStep("download")}
                      >
                        去下载
                      </button>
                    </div>

                    <SlideCanvas page={current} index={active} audience={brief.audience} />

                    <div className="rounded-2xl bg-white p-4 shadow-sm">
                      <label className="block text-sm font-medium">
                        标题
                        <input
                          className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2"
                          value={current.title}
                          onChange={(e) => updatePage({ title: e.target.value })}
                        />
                      </label>

                      <div className="mt-4 space-y-2">
                        <p className="text-sm font-medium">要点</p>
                        {current.bullets.map((bullet, bulletIndex) => (
                          <input
                            key={bulletIndex}
                            className="w-full rounded-lg border border-stone-300 px-3 py-2"
                            value={bullet}
                            onChange={(e) => updateBullet(bulletIndex, e.target.value)}
                          />
                        ))}
                        {active > 0 ? (
                          <p className="rounded-lg border border-dashed border-[#c4a46a] bg-[#f7f4ee] px-3 py-2 text-sm text-stone-500">
                            此处可添加图片
                          </p>
                        ) : null}
                      </div>

                      <label className="mt-4 block text-sm font-medium">
                        演讲稿
                        <textarea
                          className="mt-1 min-h-32 w-full rounded-lg border border-stone-300 px-3 py-2"
                          value={current.notes}
                          onChange={(e) => updatePage({ notes: e.target.value })}
                        />
                      </label>
                    </div>
                  </div>
                </section>
              ) : null}

              {createStep === "slides" && !current ? (
                <section className="rounded-2xl bg-white p-6 shadow-sm">
                  <p className="text-sm text-stone-500">请先生成全部页面。</p>
                  {hasOutline ? (
                    <button
                      type="button"
                      className="mt-4 rounded-lg bg-stone-900 px-4 py-2 text-sm text-white"
                      onClick={() => setCreateStep("outline")}
                    >
                      返回大纲
                    </button>
                  ) : null}
                </section>
              ) : null}

              {createStep === "download" ? (
                <section className="rounded-2xl bg-white p-6 shadow-sm">
                  <h2 className="text-lg font-semibold">下载</h2>
                  {hasPages ? (
                    <>
                      <p className="mt-1 text-sm text-stone-500">
                        《{brief.topic || "演示文稿"}》共 {pages.length} 页。请先核对整份内容，再下载。PPTX 会写入各页演讲稿备注。
                      </p>
                      <div className="mt-6 flex flex-wrap gap-2">
                        <button
                          type="button"
                          className="rounded-lg bg-stone-900 px-4 py-2 text-sm text-white"
                          onClick={() => downloadPptx({ topic: brief.topic, audience: brief.audience, pages })}
                        >
                          下载 PPTX
                        </button>
                        <button
                          type="button"
                          className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm"
                          onClick={() => downloadSpeakerNotes({ topic: brief.topic, pages })}
                        >
                          下载演讲稿
                        </button>
                        <button
                          type="button"
                          className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm"
                          onClick={() => setCreateStep("slides")}
                        >
                          返回幻灯片
                        </button>
                      </div>

                      <ol className="mt-6 space-y-5">
                        {pages.map((page, index) => (
                          <li key={index} className="rounded-2xl border border-stone-200 p-4">
                            <p className="text-xs tracking-wide text-stone-500">第 {index + 1} 页</p>
                            <h3 className="mt-1 text-base font-semibold">{page.title}</h3>
                            <div className="mt-3">
                              <SlideCanvas page={page} index={index} audience={brief.audience} />
                            </div>
                            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-stone-700">
                              {(page.bullets || []).map((bullet, bulletIndex) => (
                                <li key={bulletIndex}>{bullet}</li>
                              ))}
                            </ul>
                            <p className="mt-3 whitespace-pre-wrap text-sm text-stone-600">
                              演讲稿：{page.notes || "（无）"}
                            </p>
                          </li>
                        ))}
                      </ol>
                    </>
                  ) : (
                    <p className="mt-3 text-sm text-stone-500">请先生成幻灯片后再下载。</p>
                  )}
                </section>
              ) : null}
          </div>
        )}
      </main>

      {presenting && current ? (
        <PresentOverlay
          pages={pages}
          index={active}
          audience={brief.audience}
          onIndex={setActive}
          onClose={exitPresent}
        />
      ) : null}
    </div>
  );
}
