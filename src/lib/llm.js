import { connectAnnaRuntime, getAnnaRuntime, hasAnnaLlm } from "./anna.js";
import { extractJson, normalizeBullets } from "./json.js";
import { mockComplete } from "./mock.js";

// 调用点：本地无 Anna 运行时走 mock；接入宿主后改为 anna.llm.complete。
export const LLM_MODE = {
  AUTO: "auto",
  MOCK: "mock",
  ANNA: "anna",
};

let preferredMode = LLM_MODE.AUTO;

export function setLlmMode(mode) {
  preferredMode = mode;
}

export function getLlmMode() {
  return preferredMode;
}

export async function resolveActiveProvider() {
  await connectAnnaRuntime();
  if (preferredMode === LLM_MODE.MOCK) return "mock";
  if (preferredMode === LLM_MODE.ANNA) return hasAnnaLlm() ? "anna" : "mock";
  return hasAnnaLlm() ? "anna" : "mock";
}

function outlinePrompt({ topic, audience, extra, pageCount }) {
  return [
    "你是演示文稿策划。请只输出 JSON，不要 Markdown。",
    `主题：${topic}`,
    `受众：${audience || "未指定"}`,
    `页数：${pageCount}（含标题页）`,
    `补充：${extra || "无"}`,
    '格式：{"pages":[{"title":"页标题","intent":"本页要完成的事"}]}',
    "pages 数量必须等于指定页数。第一页是标题页。",
  ].join("\n");
}

function deckPrompt({ topic, audience, extra, outline }) {
  return [
    "你是演示文稿撰稿人。请只输出 JSON，不要 Markdown。",
    `主题：${topic}`,
    `受众：${audience || "未指定"}`,
    `补充：${extra || "无"}`,
    `已确认大纲：${JSON.stringify(outline)}`,
    '格式：{"pages":[{"title":"页标题","bullets":["要点1","要点2","要点3"],"notes":"演讲稿"}]}',
    "pages 数量与大纲一致。每页 3 到 5 条要点。notes 是该页口头讲解，80 到 160 字。",
  ].join("\n");
}

async function annaComplete(userText) {
  const anna = getAnnaRuntime();
  if (!anna?.llm?.complete) {
    throw new Error("当前环境没有 anna.llm.complete。");
  }

  const reply = await anna.llm.complete({
    messages: [{ role: "user", content: userText }],
    maxTokens: 4096,
    temperature: 0.4,
    systemPrompt: "你只返回合法 JSON 对象，字段名使用英文。",
  });

  return extractJson(reply?.content?.text || "");
}

export async function generateOutline(input) {
  const provider = await resolveActiveProvider();
  const raw =
    provider === "anna"
      ? await annaComplete(outlinePrompt(input))
      : await mockComplete({ ...input, kind: "outline" });

  const pages = Array.isArray(raw.pages) ? raw.pages : [];
  if (pages.length !== input.pageCount) {
    throw new Error(`大纲页数应为 ${input.pageCount}，实际为 ${pages.length}。`);
  }

  return pages.map((page, index) => ({
    title: String(page.title || `第 ${index + 1} 页`).trim(),
    intent: String(page.intent || "").trim(),
  }));
}

export async function generateDeck(input) {
  const provider = await resolveActiveProvider();
  const raw =
    provider === "anna"
      ? await annaComplete(deckPrompt(input))
      : await mockComplete({ ...input, kind: "deck" });

  const pages = Array.isArray(raw.pages) ? raw.pages : [];
  if (pages.length !== input.outline.length) {
    throw new Error("生成页数与大纲不一致。");
  }

  return pages.map((page, index) => ({
    title: String(page.title || input.outline[index].title).trim(),
    bullets: normalizeBullets(page.bullets),
    notes: String(page.notes || "").trim() || "本页演讲稿待补充。",
  }));
}
