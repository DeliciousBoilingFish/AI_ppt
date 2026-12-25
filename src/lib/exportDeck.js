import PptxGenJS from "pptxgenjs";
import {
  SLIDE_HEIGHT_IN,
  SLIDE_WIDTH_IN,
  boxFontSize,
  ensurePageBoxes,
  fontPptx,
} from "./slideBoxes.js";

function safeName(topic) {
  return (topic || "演示文稿").replace(/[\\/:*?"<>|]+/g, "_").slice(0, 40);
}

function imageHintFor(page, box) {
  const hint = String(box?.hint || page?.imageHint || "").trim();
  if (hint) return hint;
  const title = String(page?.title || "").trim();
  return title ? `适合搭配「${title}」的现场照片或示意图` : "适合本页内容的现场照片或示意图";
}

function inchX(percent) {
  return (Number(percent) / 100) * SLIDE_WIDTH_IN;
}

function inchY(percent) {
  return (Number(percent) / 100) * SLIDE_HEIGHT_IN;
}

export async function downloadPptx({ topic, audience, pages }) {
  const pptx = new PptxGenJS();
  pptx.defineLayout({ name: "WIDE", width: SLIDE_WIDTH_IN, height: SLIDE_HEIGHT_IN });
  pptx.layout = "WIDE";
  pptx.author = "AI 演示文稿";
  pptx.title = topic;
  pptx.subject = audience || "";

  pages.forEach((rawPage, index) => {
    const page = ensurePageBoxes(rawPage, index);
    const slide = pptx.addSlide();
    const isTitle = index === 0;
    slide.background = { color: isTitle ? "1C2430" : "F7F4EE" };

    if (isTitle) {
      slide.addText("演示文稿", {
        x: inchX(8),
        y: inchY(10),
        w: inchX(40),
        h: 0.32,
        fontFace: "Microsoft YaHei",
        fontSize: 12,
        color: "C4A46A",
      });
      slide.addShape(pptx.ShapeType.rect, {
        x: inchX(8),
        y: inchY(41),
        w: 0.7,
        h: 0.08,
        fill: { color: "C4A46A" },
      });
      slide.addText(audience ? `面向 ${audience}` : page.bullets?.[0] || "", {
        x: inchX(8),
        y: inchY(46),
        w: inchX(84),
        h: 0.4,
        fontFace: "Microsoft YaHei",
        fontSize: 16,
        color: "D6D3CD",
      });
    } else {
      slide.addShape(pptx.ShapeType.rect, {
        x: inchX(8),
        y: inchY(8),
        w: 0.7,
        h: 0.08,
        fill: { color: "C4A46A" },
      });
    }

    (page.boxes || []).forEach((box) => {
      if (box.kind === "image") {
        if (box.image) {
          slide.addImage({
            data: box.image,
            x: inchX(box.x),
            y: inchY(box.y),
            w: inchX(box.w),
            h: inchY(box.h || 40),
          });
        } else {
          slide.addText(imageHintFor(page, box), {
            x: inchX(box.x),
            y: inchY(box.y),
            w: inchX(box.w),
            h: inchY(box.h || 40),
            fontFace: "Microsoft YaHei",
            fontSize: 14,
            color: "8A7344",
            align: "center",
            valign: "middle",
          });
        }
        return;
      }

      const text = box.role === "bullet" ? `•  ${box.text}` : box.text;
      slide.addText(text, {
        x: inchX(box.x),
        y: inchY(box.y),
        w: inchX(box.w),
        h: inchY(box.h || 10),
        fontFace: fontPptx(box.fontFamily),
        fontSize: boxFontSize(box),
        color: isTitle ? (box.role === "title" ? "F8F5EF" : "E7E5E4") : box.role === "title" ? "1C1917" : "292524",
        bold: box.role === "title",
        valign: "top",
      });
    });
  });

  await pptx.writeFile({ fileName: `${safeName(topic)}.pptx` });
}
