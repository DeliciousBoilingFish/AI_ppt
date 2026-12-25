export const FONT_OPTIONS = [
  { id: "pingfang", label: "苹方", css: '"PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif', pptx: "Microsoft YaHei" },
  { id: "songti", label: "宋体", css: '"Songti SC", "SimSun", serif', pptx: "SimSun" },
  { id: "kaiti", label: "楷体", css: '"Kaiti SC", "KaiTi", serif', pptx: "KaiTi" },
];

export const SIZE_OPTIONS = [16, 20, 28, 36];
export const DEFAULT_FONT = "pingfang";
export const DEFAULT_SIZE = 20;
export const SLIDE_WIDTH_IN = 13.333;
export const SLIDE_HEIGHT_IN = 7.5;
export const SLIDE_REF_WIDTH = 960;

export function fontOption(id) {
  return FONT_OPTIONS.find((item) => item.id === id) || FONT_OPTIONS[0];
}

export function fontCss(id) {
  return fontOption(id).css;
}

export function fontPptx(id) {
  return fontOption(id).pptx;
}

function uid(prefix) {
  return `${prefix}-${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 6)}`;
}

function textBox({ id, role, text, x, y, w, h, fontSize }) {
  return {
    id,
    kind: "text",
    role,
    text: String(text || ""),
    x,
    y,
    w,
    h,
    fontFamily: DEFAULT_FONT,
    fontSize,
  };
}

export function defaultBoxes(page, index) {
  const isTitle = index === 0;
  const bullets = Array.isArray(page?.bullets) ? page.bullets : [];

  if (isTitle) {
    return [
      textBox({
        id: "title",
        role: "title",
        text: page?.title || "",
        x: 8,
        y: 24,
        w: 84,
        h: 14,
        fontSize: 36,
      }),
      ...bullets.map((bullet, bulletIndex) =>
        textBox({
          id: `bullet-${bulletIndex}`,
          role: "bullet",
          text: bullet,
          x: 8,
          y: 58 + bulletIndex * 8,
          w: 84,
          h: 8,
          fontSize: 20,
        }),
      ),
    ];
  }

  return [
    textBox({
      id: "title",
      role: "title",
      text: page?.title || "",
      x: 8,
      y: 12,
      w: 84,
      h: 12,
      fontSize: 30,
    }),
    ...bullets.map((bullet, bulletIndex) =>
      textBox({
        id: `bullet-${bulletIndex}`,
        role: "bullet",
        text: bullet,
        x: 8,
        y: 28 + bulletIndex * 9,
        w: 50,
        h: 8.5,
        fontSize: 16,
      }),
    ),
    {
      id: "image",
      kind: "image",
      role: "image",
      image: page?.image || "",
      hint: page?.imageHint || "",
      x: 61,
      y: 28,
      w: 31,
      h: 60,
    },
  ];
}

export function syncPageFromBoxes(page) {
  const boxes = Array.isArray(page?.boxes) ? page.boxes : [];
  const hasBoxes = boxes.length > 0 || Array.isArray(page?.boxes);
  const titleBox = boxes.find((box) => box.role === "title");
  const bulletBoxes = boxes.filter((box) => box.role === "bullet");
  const imageBox = boxes.find((box) => box.role === "image");
  return {
    ...page,
    title: titleBox ? titleBox.text : hasBoxes ? "" : page?.title || "",
    bullets: hasBoxes ? bulletBoxes.map((box) => box.text) : page?.bullets || [],
    image: imageBox ? imageBox.image || "" : hasBoxes ? "" : page?.image || "",
    imageHint: imageBox ? imageBox.hint || page?.imageHint || "" : page?.imageHint || "",
    boxes,
  };
}

export function ensurePageBoxes(page, index) {
  const next = {
    title: page?.title || "",
    bullets: Array.isArray(page?.bullets) ? page.bullets : [],
    imageHint: page?.imageHint || "",
    image: page?.image || "",
    boxes: Array.isArray(page?.boxes) ? page.boxes : defaultBoxes(page, index),
  };
  return syncPageFromBoxes(next);
}

export function insertTextBox(page, { fontFamily, fontSize } = {}) {
  const box = textBox({
    id: uid("text"),
    role: "free",
    text: "新的文本框",
    x: 12,
    y: 68,
    w: 36,
    h: 12,
    fontSize: fontSize || DEFAULT_SIZE,
  });
  box.fontFamily = fontFamily || DEFAULT_FONT;
  return {
    page: syncPageFromBoxes({ ...page, boxes: [...(page.boxes || []), box] }),
    box,
  };
}

export function insertImageBox(page, image) {
  const box = {
    id: uid("image"),
    kind: "image",
    role: "free-image",
    image: image || "",
    hint: "",
    x: 58,
    y: 22,
    w: 30,
    h: 42,
  };
  return {
    page: syncPageFromBoxes({ ...page, boxes: [...(page.boxes || []), box] }),
    box,
  };
}

export function updateBox(page, boxId, patch) {
  const boxes = (page.boxes || []).map((box) => (box.id === boxId ? { ...box, ...patch } : box));
  return syncPageFromBoxes({ ...page, boxes });
}

export function deleteBox(page, boxId) {
  const boxes = (page.boxes || []).filter((box) => box.id !== boxId);
  return syncPageFromBoxes({ ...page, boxes });
}

export const MIN_BOX_SIZE = 6;

export function boxFontSize(box) {
  const size = Number(box?.fontSize);
  return Number.isFinite(size) && size > 0 ? size : DEFAULT_SIZE;
}
