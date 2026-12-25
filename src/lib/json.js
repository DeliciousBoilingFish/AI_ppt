export function extractJson(text) {
  if (!text || typeof text !== "string") {
    throw new Error("模型没有返回文本。");
  }

  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const source = fenced ? fenced[1].trim() : trimmed;
  const start = source.indexOf("{");
  const end = source.lastIndexOf("}");
  if (start < 0 || end <= start) {
    throw new Error("无法从模型输出中解析 JSON。");
  }
  return JSON.parse(source.slice(start, end + 1));
}

export function clampPageCount(value) {
  const n = Number.parseInt(value, 10);
  if (Number.isNaN(n)) return 8;
  return Math.min(10, Math.max(6, n));
}

export function normalizeBullets(bullets) {
  const list = Array.isArray(bullets)
    ? bullets.map((item) => String(item || "").trim()).filter(Boolean)
    : [];
  if (list.length >= 3) return list.slice(0, 5);
  while (list.length < 3) list.push("待补充要点");
  return list;
}
