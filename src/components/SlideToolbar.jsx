import { useRef } from "react";
import { readImageFile } from "../lib/readImage.js";
import { DEFAULT_FONT, DEFAULT_SIZE, FONT_OPTIONS, SIZE_OPTIONS } from "../lib/slideBoxes.js";

export default function SlideToolbar({
  fontFamily,
  fontSize,
  onFontFamily,
  onFontSize,
  onInsertText,
  onInsertImage,
  onShow,
}) {
  const fileRef = useRef(null);
  async function onFileChange(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const image = await readImageFile(file);
      onInsertImage?.(image);
    } catch (error) {
      window.alert(error.message || "图片上传失败。");
    }
  }

  return (
    <div className="slide-toolbar" role="toolbar" aria-label="幻灯片工具">
      <button type="button" onClick={onInsertText}>
        插入文本框
      </button>
      <button type="button" onClick={() => fileRef.current?.click()}>
        插入图片
      </button>
      <label>
        字体
        <select
          aria-label="字体"
          value={fontFamily || DEFAULT_FONT}
          onChange={(event) => onFontFamily?.(event.target.value)}
        >
          {FONT_OPTIONS.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        字号
        <select
          aria-label="字号"
          value={String(fontSize || DEFAULT_SIZE)}
          onChange={(event) => onFontSize?.(Number(event.target.value))}
        >
          {SIZE_OPTIONS.includes(Number(fontSize))
            ? null
            : (
              <option value={String(fontSize || DEFAULT_SIZE)}>{fontSize || DEFAULT_SIZE}</option>
            )}
          {SIZE_OPTIONS.map((size) => (
            <option key={size} value={String(size)}>
              {size}
            </option>
          ))}
        </select>
      </label>
      <button type="button" className="slide-show-btn" onClick={onShow}>
        放映
      </button>
      <input
        ref={fileRef}
        className="slide-image-input"
        type="file"
        accept="image/*"
        onChange={onFileChange}
      />
    </div>
  );
}
