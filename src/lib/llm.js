import { connectAnnaRuntime, getAnnaRuntime, hasAnnaLlm } from "./anna.js";
import { apiSend, usesLocalApi } from "./api.js";
import { extractJson, normalizeBullets } from "./json.js";
import { mockComplete } from "./mock.js";

// 有宿主模型时走平台；本地开发没有运行时则走 Python 接口的 mock。不读取、不携带任何外部模型 Key。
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
  if (preferredMode === LLM_MODE.MOCK) return usesLocalApi() ? "local" : "mock";
  if (preferredMode === LLM_MODE.ANNA) return hasAnnaLlm() ? "anna" : usesLocalApi() ? "local" : "mock";
  if (hasAnnaLlm()) return "anna";
  return usesLocalApi() ? "local" : "mock";
}

async function localComplete(path, input) {
  return apiSend(path, "POST", input);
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
    '格式：{"pages":[{"title":"页标题","bullets":["要点1","要点2","要点3"],"imageHint":"这页适合的图片"}]}',
    "pages 数量与大纲一致。每页 3 到 5 条要点。imageHint 用一句话说明这页适合放什么图。标题页 imageHint 可为空。",
  ].join("\n");
}

function llmErrorMessage(error) {
  const code = error?.code || error?.error?.code || "";
  if (code === "quota_exceeded" || code === "APP_QUOTA_EXCEEDED") {
    return "额度不足，请稍后重试。";
  }
  if (code === "not_implemented" || code === "llm_disabled") {
    return "当前宿主未提供模型能力。";
  }
  return error?.message || error?.error?.message || "模型调用失败。";
}

function unwrapReply(reply) {
  if (!reply) {
    throw new Error("模型没有返回结果。");
  }
  if (reply.ok === false) {
    const wrapped = new Error(reply.error?.message || "模型调用失败。");
    wrapped.code = reply.error?.code;
    throw wrapped;
  }
  if (reply.ok === true && reply.result) return reply.result;
  return reply;
}

function replyText(reply) {
  const content = reply?.content;
  if (typeof content === "string") return content;
  if (typeof content?.text === "string") return content.text;
  if (Array.isArray(content)) {
    return content
      .map((block) => (typeof block === "string" ? block : block?.text || ""))
      .join("");
  }
  if (typeof reply?.text === "string") return reply.text;
  return "";
}

function completeRequest(userText, maxTokens) {
  return {
    messages: [{ role: "user", content: { type: "text", text: userText } }],
    maxTokens,
    temperature: 0.4,
    thinking: false,
    systemPrompt: "你只返回合法 JSON 对象，字段名使用英文。",
  };
}

async function readLlmStream(stream) {
  let text = "";
  let terminal = null;

  for await (const frame of stream) {
    if (!frame) continue;
    if (frame.event === "model_token" && frame.text) text += frame.text;
    if (typeof frame === "string") text += frame;
    if (frame.event === "complete" || frame.role === "assistant") {
      terminal = frame;
    }
  }

  if (terminal) return unwrapReply(terminal);
  return { content: { type: "text", text }, stopReason: "endTurn" };
}

async function annaComplete(userText, { maxTokens, preferStream = false } = {}) {
  const anna = getAnnaRuntime();
  const request = completeRequest(userText, maxTokens);

  try {
    let reply = null;

    if (preferStream && typeof anna?.llm?.stream === "function") {
      try {
        reply = await readLlmStream(await anna.llm.stream(request));
      } catch (streamError) {
        if (typeof anna?.llm?.complete !== "function") throw streamError;
        reply = unwrapReply(await anna.llm.complete(request));
      }
    } else if (typeof anna?.llm?.complete === "function") {
      reply = unwrapReply(await anna.llm.complete(request));
      if (reply?.stopReason === "maxTokens" && typeof anna?.llm?.stream === "function") {
        reply = await readLlmStream(await anna.llm.stream(request));
      }
    } else if (typeof anna?.llm?.stream === "function") {
      reply = await readLlmStream(await anna.llm.stream(request));
    } else {
      throw new Error("当前环境没有 anna.llm.complete。");
    }

    if (reply?.stopReason === "maxTokens") {
      throw new Error("模型输出被截断，请重试。");
    }

    return extractJson(replyText(reply));
  } catch (error) {
    throw new Error(llmErrorMessage(error));
  }
}

export async function generateOutline(input) {
  const provider = await resolveActiveProvider();
  const raw =
    provider === "anna"
      ? await annaComplete(outlinePrompt(input), { maxTokens: Math.max(2048, (input.pageCount || 8) * 120) })
      : provider === "local"
        ? await localComplete("/api/outline", input)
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
      ? await annaComplete(deckPrompt(input), { maxTokens: 8192, preferStream: true })
      : provider === "local"
        ? await localComplete("/api/deck", { ...input, outline: input.outline })
        : await mockComplete({ ...input, kind: "deck" });

  const pages = Array.isArray(raw.pages) ? raw.pages : [];
  if (pages.length !== input.outline.length) {
    throw new Error("生成页数与大纲不一致。");
  }

  return pages.map((page, index) => {
    const title = String(page.title || input.outline[index].title).trim();
    return {
      title,
      bullets: normalizeBullets(page.bullets),
      imageHint: String(page.imageHint || "").trim() || (index === 0 ? "" : `适合搭配「${title}」的现场照片或示意图`),
      image: "",
    };
  });
}
