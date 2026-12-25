import PptxGenJS from "pptxgenjs";

function safeName(topic) {
  return (topic || "演示文稿").replace(/[\\/:*?"<>|]+/g, "_").slice(0, 40);
}

function imageHintFor(page) {
  const hint = String(page?.imageHint || "").trim();
  if (hint) return hint;
  const title = String(page?.title || "").trim();
  return title ? `适合搭配「${title}」的现场照片或示意图` : "适合本页内容的现场照片或示意图";
}

export async function downloadPptx({ topic, audience, pages }) {
  const pptx = new PptxGenJS();
  pptx.defineLayout({ name: "WIDE", width: 13.333, height: 7.5 });
  pptx.layout = "WIDE";
  pptx.author = "AI 演示文稿";
  pptx.title = topic;
  pptx.subject = audience || "";

  pages.forEach((page, index) => {
    const slide = pptx.addSlide();
    const isTitle = index === 0;
    slide.background = { color: isTitle ? "1C2430" : "F7F4EE" };

    if (isTitle) {
      slide.addText(page.title, {
        x: 0.8,
        y: 2.2,
        w: 11.7,
        h: 1.4,
        fontFace: "Microsoft YaHei",
        fontSize: 32,
        color: "F8F5EF",
        bold: true,
      });
      slide.addText((page.bullets || []).join("   ·   "), {
        x: 0.8,
        y: 3.8,
        w: 11.7,
        h: 0.9,
        fontFace: "Microsoft YaHei",
        fontSize: 16,
        color: "D6D3CD",
      });
      return;
    }

    slide.addShape(pptx.ShapeType.rect, {
      x: 0.8,
      y: 0.55,
      w: 0.7,
      h: 0.08,
      fill: { color: "C4A46A" },
    });
    slide.addText(page.title, {
      x: 0.8,
      y: 0.75,
      w: 11.7,
      h: 0.8,
      fontFace: "Microsoft YaHei",
      fontSize: 26,
      color: "1C1917",
      bold: true,
    });
    (page.bullets || []).forEach((bullet, bulletIndex) => {
      slide.addText(`•  ${bullet}`, {
        x: 0.9,
        y: 1.8 + bulletIndex * 0.78,
        w: 6.3,
        h: 0.7,
        fontFace: "Microsoft YaHei",
        fontSize: 16,
        color: "292524",
      });
    });

    if (page.image) {
      slide.addImage({
        data: page.image,
        x: 7.55,
        y: 1.8,
        w: 4.95,
        h: 4.7,
      });
    } else {
      slide.addText(imageHintFor(page), {
        x: 7.55,
        y: 3.7,
        w: 4.95,
        h: 1.1,
        fontFace: "Microsoft YaHei",
        fontSize: 14,
        color: "8A7344",
        align: "center",
        valign: "middle",
      });
    }
  });

  await pptx.writeFile({ fileName: `${safeName(topic)}.pptx` });
}
