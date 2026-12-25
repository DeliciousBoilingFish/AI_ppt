import { useEffect, useMemo, useRef, useState } from "react";
import SlideCanvas from "./components/SlideCanvas.jsx";
import SlideToolbar from "./components/SlideToolbar.jsx";
import { connectAnnaRuntime } from "./lib/anna.js";
import { downloadPptx } from "./lib/exportDeck.js";
import { clampPageCount } from "./lib/json.js";
import { generateDeck, generateOutline, resolveActiveProvider } from "./lib/llm.js";
import {
  DEFAULT_FONT,
  DEFAULT_SIZE,
  boxFontSize,
  ensurePageBoxes,
  deleteBox,
  insertImageBox,
  insertTextBox,
  updateBox,
} from "./lib/slideBoxes.js";
import { createWorkId, deleteWork, loadWork, loadWorks, saveWork } from "./lib/works.js";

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

function persistablePages(pages) {
  return pages.map((page, index) => ensurePageBoxes(page, index));
}

export default function App() {
  const [view, setView] = useState(VIEWS.WORKS);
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
  const [works, setWorks] = useState([]);
  const [currentWorkId, setCurrentWorkId] = useState("");
  const [pendingDeleteId, setPendingDeleteId] = useState("");
  const deletedWorkIdsRef = useRef(new Set());
  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const createMenuRef = useRef(null);
  const thumbsRef = useRef(null);
  const thumbBarRef = useRef(null);
  const thumbDragRef = useRef(null);
  const [thumbBar, setThumbBar] = useState({ visible: false, top: 0, height: 48 });
  const [showing, setShowing] = useState(false);
  const [selectedBoxId, setSelectedBoxId] = useState("");
  const [toolbarFont, setToolbarFont] = useState(DEFAULT_FONT);
  const [toolbarSize, setToolbarSize] = useState(DEFAULT_SIZE);

  useEffect(() => {
    connectAnnaRuntime().then(() => resolveActiveProvider().then(setProvider));
    loadWorks()
      .then(setWorks)
      .catch((err) => setError(err.message || "无法读取作品列表。"));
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

  async function persistCurrentWork(nextPages = pages, nextOutline = outline) {
    if (!currentWorkId || nextPages.length === 0) return works;
    if (deletedWorkIdsRef.current.has(currentWorkId)) return works;
    const existing = works.find((item) => item.id === currentWorkId);
    const saved = await saveWork({
      id: currentWorkId,
      topic: brief.topic || topic.trim() || existing?.topic || "未命名作品",
      audience: brief.audience,
      extra: brief.extra,
      pageCount: brief.pageCount,
      outline: nextOutline,
      pages: persistablePages(nextPages),
      createdAt: existing?.createdAt || new Date().toISOString(),
    });
    if (deletedWorkIdsRef.current.has(currentWorkId)) return works;
    setWorks(saved);
    return saved;
  }

  useEffect(() => {
    if (!currentWorkId || pages.length === 0) return undefined;
    const timer = setTimeout(() => {
      persistCurrentWork(pages, outline).catch((err) => {
        setError(err.message || "保存作品失败。");
      });
    }, 200);
    return () => clearTimeout(timer);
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
    setPendingDeleteId("");
    setCreateStep("form");
    setError("");
    setFailedKind("");
    setBusy("");
    setShowing(false);
    setSelectedBoxId("");
    setToolbarFont(DEFAULT_FONT);
    setToolbarSize(DEFAULT_SIZE);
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
      const saved = await saveWork({
        id: workId,
        topic: brief.topic,
        audience: brief.audience,
        extra: brief.extra,
        pageCount: brief.pageCount,
        outline,
        pages: persistablePages(next),
        createdAt: existing?.createdAt || new Date().toISOString(),
      });
      setCurrentWorkId(workId);
      setWorks(saved);
      setPages(persistablePages(next));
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
    setPages((prev) => prev.map((page, i) => (i === active ? ensurePageBoxes({ ...page, ...patch }, i) : page)));
  }

  function goPage(nextIndex) {
    setActive(Math.min(pages.length - 1, Math.max(0, nextIndex)));
    setSelectedBoxId("");
  }

  function askRemoveWork(work, event) {
    event?.preventDefault?.();
    event?.stopPropagation?.();
    setPendingDeleteId(work.id);
    setError("");
  }

  function cancelRemoveWork(event) {
    event?.preventDefault?.();
    event?.stopPropagation?.();
    setPendingDeleteId("");
  }

  async function confirmRemoveWork(work, event) {
    event?.preventDefault?.();
    event?.stopPropagation?.();
    deletedWorkIdsRef.current.add(work.id);
    setPendingDeleteId("");
    try {
      const next = await deleteWork(work.id);
      setWorks(next.filter((item) => item.id !== work.id));
      if (currentWorkId === work.id) {
        resetDraft();
        setView(VIEWS.WORKS);
      }
    } catch (err) {
      deletedWorkIdsRef.current.delete(work.id);
      setError(err.message || "删除作品失败。");
    }
  }

  function deletePage(index) {
    if (pages.length <= 1) return;
    const nextPages = pages.filter((_, i) => i !== index).map((page, i) => ensurePageBoxes(page, i));
    const nextOutline =
      outline.length === pages.length ? outline.filter((_, i) => i !== index) : outline;
    let nextActive = active;
    if (index < active) nextActive = active - 1;
    else if (index === active) nextActive = Math.min(index, nextPages.length - 1);
    setPages(nextPages);
    setOutline(nextOutline);
    setPageCount(nextPages.length);
    setActive(nextActive);
    setSelectedBoxId("");
  }

  function selectedBox() {
    if (!current) return null;
    return ensurePageBoxes(current, active).boxes.find((box) => box.id === selectedBoxId) || null;
  }

  function applySelectedType(patch) {
    const box = selectedBox();
    if (!box || box.kind !== "text") return;
    updatePage(updateBox(ensurePageBoxes(current, active), box.id, patch));
  }

  function onInsertText() {
    const page = ensurePageBoxes(current, active);
    const inserted = insertTextBox(page, { fontFamily: toolbarFont, fontSize: toolbarSize });
    updatePage(inserted.page);
    setSelectedBoxId(inserted.box.id);
  }

  function onInsertImage(image) {
    const page = ensurePageBoxes(current, active);
    const inserted = insertImageBox(page, image);
    updatePage(inserted.page);
    setSelectedBoxId(inserted.box.id);
  }

  function onSelectBox(boxId) {
    setSelectedBoxId(boxId);
    if (!boxId || !current) return;
    const box = ensurePageBoxes(current, active).boxes.find((item) => item.id === boxId);
    if (box?.kind === "text") {
      setToolbarFont(box.fontFamily || DEFAULT_FONT);
      setToolbarSize(boxFontSize(box));
    }
  }

  function syncThumbBar() {
    const el = thumbsRef.current;
    if (!el) return;
    const overflow = el.scrollHeight - el.clientHeight;
    if (overflow <= 1) {
      setThumbBar({ visible: false, top: 0, height: 48 });
      return;
    }
    const height = Math.max(36, (el.clientHeight / el.scrollHeight) * el.clientHeight);
    const maxTop = Math.max(0, el.clientHeight - height);
    const top = (el.scrollTop / overflow) * maxTop;
    setThumbBar({ visible: true, top, height });
  }

  function moveThumbBarTo(clientY) {
    const list = thumbsRef.current;
    const track = thumbBarRef.current;
    const drag = thumbDragRef.current;
    if (!list || !track || !drag) return;
    const overflow = list.scrollHeight - list.clientHeight;
    const maxTop = Math.max(0, track.clientHeight - thumbBar.height);
    const top = Math.min(maxTop, Math.max(0, clientY - drag.trackTop - drag.offset));
    list.scrollTop = maxTop <= 0 || overflow <= 0 ? 0 : (top / maxTop) * overflow;
    syncThumbBar();
  }

  function onThumbBarPointerDown(event) {
    const list = thumbsRef.current;
    const track = thumbBarRef.current;
    if (!list || !track) return;
    event.preventDefault();
    track.setPointerCapture(event.pointerId);
    const rect = track.getBoundingClientRect();
    const thumbRect = track.querySelector(".slide-thumbs-bar-thumb")?.getBoundingClientRect();
    const onThumb = thumbRect && event.clientY >= thumbRect.top && event.clientY <= thumbRect.bottom;
    const offset = onThumb ? event.clientY - thumbRect.top : thumbBar.height / 2;
    thumbDragRef.current = { offset, trackTop: rect.top };
    moveThumbBarTo(event.clientY);
  }

  function onThumbBarPointerMove(event) {
    if (!thumbDragRef.current) return;
    moveThumbBarTo(event.clientY);
  }

  function onThumbBarPointerUp(event) {
    if (!thumbDragRef.current) return;
    thumbDragRef.current = null;
    if (thumbBarRef.current?.hasPointerCapture?.(event.pointerId)) {
      thumbBarRef.current.releasePointerCapture(event.pointerId);
    }
  }

  useEffect(() => {
    if (view !== VIEWS.CREATE || createStep !== "slides") return undefined;
    syncThumbBar();
    const el = thumbsRef.current;
    if (!el) return undefined;
    const observer = new ResizeObserver(() => syncThumbBar());
    observer.observe(el);
    function onWheel(event) {
      if (el.scrollHeight <= el.clientHeight + 1) return;
      const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
      if (!delta) return;
      const next = Math.min(el.scrollHeight - el.clientHeight, Math.max(0, el.scrollTop + delta));
      if (next === el.scrollTop) return;
      event.preventDefault();
      el.scrollTop = next;
      syncThumbBar();
    }
    el.addEventListener("wheel", onWheel, { passive: false });
    const bar = thumbBarRef.current;
    function onBarWheel(event) {
      if (el.scrollHeight <= el.clientHeight + 1) return;
      const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
      if (!delta) return;
      event.preventDefault();
      el.scrollTop = Math.min(el.scrollHeight - el.clientHeight, Math.max(0, el.scrollTop + delta));
      syncThumbBar();
    }
    bar?.addEventListener("wheel", onBarWheel, { passive: false });
    return () => {
      observer.disconnect();
      el.removeEventListener("wheel", onWheel);
      bar?.removeEventListener("wheel", onBarWheel);
    };
  }, [view, createStep, pages, active, thumbBar.visible, thumbBar.height]);

  async function openWork(work) {
    try {
      const latest = (await loadWork(work.id)) || work;
      setTopic(latest.topic || "");
      setAudience(latest.audience || "");
      setPageCount(latest.pageCount || 8);
      setExtra(latest.extra || "");
      setOutline(Array.isArray(latest.outline) ? latest.outline : []);
      setPages(Array.isArray(latest.pages) ? persistablePages(latest.pages) : []);
      setActive(0);
      setCurrentWorkId(latest.id);
      setError("");
      setFailedKind("");
      setView(VIEWS.CREATE);
      setCreateStep(Array.isArray(latest.pages) && latest.pages.length > 0 ? "slides" : "outline");
      setShowing(false);
      setSelectedBoxId("");
    } catch (err) {
      setError(err.message || "读取作品失败。");
    }
  }

  useEffect(() => {
    if (view !== VIEWS.CREATE || createStep !== "slides" || pages.length === 0) return undefined;
    function onKey(event) {
      if (showing) {
        if (event.key === "Escape") {
          event.preventDefault();
          setShowing(false);
          return;
        }
        if (event.key === "ArrowRight") {
          event.preventDefault();
          setActive((index) => Math.min(pages.length - 1, index + 1));
        }
        if (event.key === "ArrowLeft") {
          event.preventDefault();
          setActive((index) => Math.max(0, index - 1));
        }
        return;
      }
      const target = event.target;
      if (target && (target.isContentEditable || target.closest?.("[contenteditable='true']"))) return;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if ((event.key === "Delete" || event.key === "Backspace") && selectedBoxId && current) {
        event.preventDefault();
        updatePage(deleteBox(ensurePageBoxes(current, active), selectedBoxId));
        setSelectedBoxId("");
        return;
      }
      if (event.key === "Delete") {
        event.preventDefault();
        deletePage(active);
        return;
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        setActive((index) => Math.min(pages.length - 1, index + 1));
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        setActive((index) => Math.max(0, index - 1));
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [view, createStep, pages, active, showing, selectedBoxId, current]);

  return (
    <div
      className={`flex flex-col ${
        view === VIEWS.CREATE && createStep === "slides" ? "slides-shell" : "min-h-screen"
      }`}
    >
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
                loadWorks()
                  .then(setWorks)
                  .catch((err) => setError(err.message || "无法读取作品列表。"));
                setView(VIEWS.WORKS);
                setCreateMenuOpen(false);
                setPendingDeleteId("");
                setError("");
                setShowing(false);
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
            {provider === "anna" ? "平台模型" : provider === "local" ? "本地接口" : "本地演示生成"}
          </p>
        </div>
      </header>

      <main
        className={`mx-auto flex w-full flex-1 flex-col px-5 py-6 ${
          createStep === "slides" && view === VIEWS.CREATE ? "min-h-0 max-w-7xl" : "max-w-6xl"
        }`}
      >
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
                <p className="mt-1 text-sm text-stone-500">生成过的演示会保存在本地接口里，刷新后仍可打开。</p>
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
                  <li key={work.id} className="relative">
                    <button
                      type="button"
                      className="w-full rounded-2xl border border-stone-200 bg-white p-5 pr-20 text-left shadow-sm hover:border-[#c4a46a]"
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
                    {pendingDeleteId === work.id ? (
                      <div className="work-delete-confirm" onClick={(event) => event.stopPropagation()}>
                        <p>确定删除「{work.topic || "未命名作品"}」？</p>
                        <div className="work-delete-confirm-actions">
                          <button type="button" className="work-delete-cancel" onClick={cancelRemoveWork}>
                            取消
                          </button>
                          <button
                            type="button"
                            className="work-delete"
                            aria-label={`确认删除作品 ${work.topic || "未命名作品"}`}
                            onClick={(event) => confirmRemoveWork(work, event)}
                          >
                            确认删除
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="work-delete"
                        aria-label={`删除作品 ${work.topic || "未命名作品"}`}
                        onClick={(event) => askRemoveWork(work, event)}
                      >
                        删除
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : (
          <div className={createStep === "slides" ? "flex min-h-0 flex-1 flex-col" : undefined}>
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
                    页数（推荐 8）
                    <input
                      type="number"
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
                <section className="slide-editor">
                  <aside className="slide-thumbs-shell" aria-label="幻灯片缩略图">
                    <div className="slide-thumbs" id="slide-thumbs" ref={thumbsRef} onScroll={syncThumbBar} tabIndex={0}>
                      {pages.map((page, index) => (
                        <div key={index} className="slide-thumb-item">
                          <button
                            type="button"
                            className={`slide-thumb${index === active ? " is-active" : ""}`}
                            aria-label={`第 ${index + 1} 页 ${page.title}`}
                            aria-current={index === active ? "page" : undefined}
                            onClick={() => goPage(index)}
                          >
                            <SlideCanvas page={page} index={index} compact />
                          </button>
                        </div>
                      ))}
                    </div>
                    {thumbBar.visible ? (
                      <div
                        className="slide-thumbs-bar"
                        ref={thumbBarRef}
                        role="scrollbar"
                        aria-label="缩略图列表滚动条"
                        aria-controls="slide-thumbs"
                        aria-orientation="vertical"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        onPointerDown={onThumbBarPointerDown}
                        onPointerMove={onThumbBarPointerMove}
                        onPointerUp={onThumbBarPointerUp}
                        onPointerCancel={onThumbBarPointerUp}
                      >
                        <div
                          className="slide-thumbs-bar-thumb"
                          style={{ height: `${thumbBar.height}px`, transform: `translateY(${thumbBar.top}px)` }}
                        />
                      </div>
                    ) : null}
                  </aside>

                  <div className="slide-stage">
                    <button
                      type="button"
                      className="slide-arrow"
                      aria-label="上一页"
                      disabled={active === 0}
                      onClick={() => goPage(active - 1)}
                    >
                      ‹
                    </button>
                    <div className="slide-stage-main">
                      <SlideToolbar
                        fontFamily={toolbarFont}
                        fontSize={toolbarSize}
                        onFontFamily={(value) => {
                          setToolbarFont(value);
                          applySelectedType({ fontFamily: value });
                        }}
                        onFontSize={(value) => {
                          setToolbarSize(value);
                          applySelectedType({ fontSize: value });
                        }}
                        onInsertText={onInsertText}
                        onInsertImage={onInsertImage}
                        onShow={() => setShowing(true)}
                      />
                      <SlideCanvas
                        page={current}
                        index={active}
                        editable
                        selectedId={selectedBoxId}
                        onSelect={onSelectBox}
                        onChange={updatePage}
                      />
                    </div>
                    <button
                      type="button"
                      className="slide-arrow"
                      aria-label="下一页"
                      disabled={active === pages.length - 1}
                      onClick={() => goPage(active + 1)}
                    >
                      ›
                    </button>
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
                <section className="mx-auto max-w-xl rounded-2xl bg-white p-6 shadow-sm">
                  <p className="text-xs tracking-[0.16em] text-[#c4a46a]">下载</p>
                  {hasPages ? (
                    <>
                      <h2 className="mt-2 text-xl font-semibold">{brief.topic || "演示文稿"}</h2>
                      <p className="mt-2 text-sm text-stone-500">
                        {brief.audience ? `面向 ${brief.audience}` : "未指定受众"}
                        {` · ${pages.length} 页`}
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
                          onClick={() => setCreateStep("slides")}
                        >
                          返回幻灯片
                        </button>
                      </div>
                    </>
                  ) : (
                    <p className="mt-3 text-sm text-stone-500">请先生成幻灯片后再下载。</p>
                  )}
                </section>
              ) : null}
          </div>
        )}
      </main>

      {showing && current ? (
        <div className="slide-show" role="dialog" aria-label="幻灯片放映">
          <button type="button" className="slide-show-exit" onClick={() => setShowing(false)}>
            退出放映
          </button>
          <button
            type="button"
            className="slide-arrow slide-show-arrow"
            aria-label="上一页"
            disabled={active === 0}
            onClick={() => goPage(active - 1)}
          >
            ‹
          </button>
          <button
            type="button"
            className="slide-show-hit"
            aria-label="下一页"
            onClick={() => goPage(Math.min(pages.length - 1, active + 1))}
          >
            <SlideCanvas page={current} index={active} />
          </button>
          <button
            type="button"
            className="slide-arrow slide-show-arrow"
            aria-label="下一页"
            disabled={active === pages.length - 1}
            onClick={() => goPage(active + 1)}
          >
            ›
          </button>
        </div>
      ) : null}
    </div>
  );
}
