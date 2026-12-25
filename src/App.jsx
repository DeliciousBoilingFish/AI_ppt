import { useEffect, useMemo, useState } from "react";
import PresentOverlay from "./components/PresentOverlay.jsx";
import SlideCanvas from "./components/SlideCanvas.jsx";
import { connectAnnaRuntime } from "./lib/anna.js";
import { downloadPptx, downloadSpeakerNotes } from "./lib/exportDeck.js";
import { clampPageCount } from "./lib/json.js";
import { generateDeck, generateOutline, resolveActiveProvider } from "./lib/llm.js";

const STEPS = {
  FORM: "form",
  OUTLINE: "outline",
  DECK: "deck",
};

export default function App() {
  const [step, setStep] = useState(STEPS.FORM);
  const [topic, setTopic] = useState("");
  const [audience, setAudience] = useState("");
  const [pageCount, setPageCount] = useState(8);
  const [extra, setExtra] = useState("");
  const [outline, setOutline] = useState([]);
  const [pages, setPages] = useState([]);
  const [active, setActive] = useState(0);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [provider, setProvider] = useState("mock");
  const [presenting, setPresenting] = useState(false);

  useEffect(() => {
    connectAnnaRuntime().then(() => resolveActiveProvider().then(setProvider));
  }, []);

  const current = pages[active];
  const canGenerateOutline = topic.trim().length > 0 && !busy;

  const brief = useMemo(
    () => ({
      topic: topic.trim(),
      audience: audience.trim(),
      extra: extra.trim(),
      pageCount: clampPageCount(pageCount),
    }),
    [topic, audience, extra, pageCount],
  );

  async function onCreateOutline(event) {
    event.preventDefault();
    if (!brief.topic) {
      setError("请填写主题。");
      return;
    }
    setError("");
    setBusy("正在生成大纲…");
    try {
      const next = await generateOutline(brief);
      setOutline(next);
      setStep(STEPS.OUTLINE);
    } catch (err) {
      setError(err.message || "大纲生成失败。");
    } finally {
      setBusy("");
    }
  }

  async function onCreateDeck() {
    setError("");
    setBusy("正在生成全部页面…");
    try {
      const next = await generateDeck({ ...brief, outline });
      setPages(next);
      setActive(0);
      setStep(STEPS.DECK);
    } catch (err) {
      setError(err.message || "整份生成失败。");
    } finally {
      setBusy("");
    }
  }

  function updateOutlineTitle(index, title) {
    setOutline((prev) => prev.map((item, i) => (i === index ? { ...item, title } : item)));
  }

  function updatePage(patch) {
    setPages((prev) => prev.map((page, i) => (i === active ? { ...page, ...patch } : page)));
  }

  function updateBullet(bulletIndex, value) {
    const bullets = [...(current?.bullets || [])];
    bullets[bulletIndex] = value;
    updatePage({ bullets });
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
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <div>
            <p className="text-xs tracking-[0.2em] text-stone-500">AI PPT</p>
            <h1 className="text-xl font-semibold">演示文稿工作台</h1>
          </div>
          <p className="text-sm text-stone-500">
            {provider === "anna" ? "平台模型" : "本地演示生成"}
          </p>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-6">
        {error ? (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        ) : null}

        {step === STEPS.FORM ? (
          <form onSubmit={onCreateOutline} className="mx-auto max-w-2xl rounded-2xl bg-white p-6 shadow-sm">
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
              />
            </label>

            <label className="mt-4 block text-sm font-medium">
              受众
              <input
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2"
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                placeholder="例如：市政交通部门"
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
              />
            </label>

            <label className="mt-4 block text-sm font-medium">
              补充文字（可选）
              <textarea
                className="mt-1 min-h-28 w-full rounded-lg border border-stone-300 px-3 py-2"
                value={extra}
                onChange={(e) => setExtra(e.target.value)}
                placeholder="可粘贴背景、数据或希望强调的观点"
              />
            </label>

            <button
              type="submit"
              disabled={!canGenerateOutline}
              className="mt-6 rounded-lg bg-stone-900 px-4 py-2 text-white disabled:opacity-50"
            >
              {busy || "生成大纲"}
            </button>
          </form>
        ) : null}

        {step === STEPS.OUTLINE ? (
          <section className="rounded-2xl bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">确认大纲</h2>
                <p className="text-sm text-stone-500">可改每页标题。生成整份后，改文字不会再次调用模型。</p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  onClick={() => setStep(STEPS.FORM)}
                >
                  返回修改信息
                </button>
                <button
                  type="button"
                  disabled={Boolean(busy)}
                  className="rounded-lg bg-stone-900 px-4 py-2 text-sm text-white disabled:opacity-50"
                  onClick={onCreateDeck}
                >
                  {busy || "生成全部页面"}
                </button>
              </div>
            </div>

            <ol className="mt-5 space-y-3">
              {outline.map((item, index) => (
                <li key={index} className="rounded-xl border border-stone-200 p-3">
                  <p className="text-xs text-stone-500">
                    第 {index + 1} 页{index === 0 ? " · 标题页" : ""}
                    {item.intent ? ` · ${item.intent}` : ""}
                  </p>
                  <input
                    className="mt-2 w-full rounded-lg border border-stone-300 px-3 py-2"
                    value={item.title}
                    onChange={(e) => updateOutlineTitle(index, e.target.value)}
                  />
                </li>
              ))}
            </ol>
          </section>
        ) : null}

        {step === STEPS.DECK && current ? (
          <section className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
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
                  onClick={() => setStep(STEPS.OUTLINE)}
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
                  onClick={() => downloadPptx({ topic: brief.topic, audience: brief.audience, pages })}
                >
                  下载 PPTX
                </button>
                <button
                  type="button"
                  className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                  onClick={() => downloadSpeakerNotes({ topic: brief.topic, pages })}
                >
                  下载演讲稿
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
      </main>

      {presenting ? (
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
