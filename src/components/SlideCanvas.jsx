import { useEffect, useRef, useState } from "react";
import { readImageFile } from "../lib/readImage.js";
import {
  boxFontSize,
  ensurePageBoxes,
  fontCss,
  updateBox,
} from "../lib/slideBoxes.js";

function imageHintFor(page, box) {
  const hint = String(box?.hint || page?.imageHint || "").trim();
  if (hint) return hint;
  const title = String(page?.title || "").trim();
  return title ? `适合搭配「${title}」的现场照片或示意图` : "适合本页内容的现场照片或示意图";
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function EditableText({
  value,
  editable,
  selected,
  editing,
  ariaLabel,
  onSelect,
  onStartEdit,
  onCommit,
}) {
  const ref = useRef(null);

  useEffect(() => {
    if (!editing || !ref.current) return;
    ref.current.focus();
    const range = document.createRange();
    range.selectNodeContents(ref.current);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }, [editing]);

  if (!editable) {
    return <div className="slide-box-text">{value}</div>;
  }

  return (
    <div
      ref={ref}
      className={`slide-box-text slide-edit${selected ? " is-selected" : ""}${editing ? " is-editing" : ""}`}
      contentEditable={editing}
      suppressContentEditableWarning
      role={editing ? "textbox" : "button"}
      tabIndex={0}
      aria-label={ariaLabel}
      onClick={(event) => {
        event.stopPropagation();
        if (!editing) onSelect();
      }}
      onDoubleClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onStartEdit();
      }}
      onBlur={(event) => {
        if (!editing) return;
        const next = event.currentTarget.innerText.replace(/\s+/g, " ").trim();
        onCommit(next || value);
      }}
      onKeyDown={(event) => {
        if (!editing) return;
        if (event.key === "Enter") {
          event.preventDefault();
          event.currentTarget.blur();
        }
        if (event.key === "Escape") {
          event.preventDefault();
          event.currentTarget.textContent = value;
          event.currentTarget.blur();
        }
      }}
    >
      {value}
    </div>
  );
}

export default function SlideCanvas({
  page,
  index,
  audience,
  editable = false,
  compact = false,
  selectedId = "",
  onSelect,
  onChange,
}) {
  const isTitle = index === 0;
  const [editing, setEditing] = useState("");
  const [imageError, setImageError] = useState("");
  const fileRef = useRef(null);
  const slideRef = useRef(null);
  const dragRef = useRef(null);
  const pendingImageId = useRef("");
  const canEdit = editable && !compact;
  const boxed = ensurePageBoxes(page, index);
  const selected = canEdit ? selectedId : "";

  useEffect(() => {
    setEditing("");
    setImageError("");
    dragRef.current = null;
  }, [index, page?.title]);

  function selectBox(boxId) {
    onSelect?.(boxId);
  }

  function startEdit(boxId) {
    onSelect?.(boxId);
    setEditing(boxId);
  }

  function commitText(boxId, next) {
    setEditing("");
    const current = boxed.boxes.find((box) => box.id === boxId);
    if (!current || next === current.text) return;
    onChange?.(updateBox(boxed, boxId, { text: next }));
  }

  function onBoxPointerDown(event, box) {
    if (!canEdit || editing === box.id) return;
    if (event.button != null && event.button !== 0) return;
    event.stopPropagation();
    if (editing && editing !== box.id) {
      selectBox(box.id);
      return;
    }
    const wasSelected = selected === box.id;
    selectBox(box.id);
    const slide = slideRef.current;
    if (!slide) return;
    const rect = slide.getBoundingClientRect();
    const target = event.currentTarget;
    dragRef.current = {
      id: box.id,
      kind: box.kind,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      origX: box.x,
      origY: box.y,
      width: box.w,
      height: (target.offsetHeight / rect.height) * 100,
      slideW: rect.width,
      slideH: rect.height,
      moved: false,
      wasSelected,
    };
    target.setPointerCapture?.(event.pointerId);
  }

  function onBoxPointerMove(event) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = ((event.clientX - drag.startX) / drag.slideW) * 100;
    const dy = ((event.clientY - drag.startY) / drag.slideH) * 100;
    if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 4) return;
    drag.moved = true;
    const nextX = clamp(drag.origX + dx, 0, Math.max(0, 100 - drag.width));
    const nextY = clamp(drag.origY + dy, 0, Math.max(0, 100 - drag.height));
    const node = slideRef.current?.querySelector(`[data-box-id="${drag.id}"]`);
    if (node) {
      node.style.left = `${nextX}%`;
      node.style.top = `${nextY}%`;
    }
    drag.nextX = nextX;
    drag.nextY = nextY;
  }

  async function onBoxPointerUp(event, box) {
    const drag = dragRef.current;
    if (!drag || drag.id !== box.id) return;
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (drag.moved && drag.nextX != null) {
      onChange?.(updateBox(boxed, box.id, { x: drag.nextX, y: drag.nextY }));
      return;
    }
    if (box.kind === "image" && drag.wasSelected) {
      pendingImageId.current = box.id;
      fileRef.current?.click();
    }
  }

  async function onFileChange(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    const boxId = pendingImageId.current;
    pendingImageId.current = "";
    if (!file || !boxId) return;
    try {
      const image = await readImageFile(file);
      setImageError("");
      onChange?.(updateBox(boxed, boxId, { image }));
    } catch (error) {
      setImageError(error.message || "图片上传失败。");
    }
  }

  return (
    <article
      ref={slideRef}
      className={`slide-canvas ${isTitle ? "slide-title" : "slide-content"}${compact ? " slide-compact" : ""}`}
      onClick={() => {
        if (!canEdit) return;
        onSelect?.("");
      }}
    >
      {isTitle ? <p className="slide-kicker slide-chrome">演示文稿</p> : null}
      <div className={`slide-rule slide-chrome${isTitle ? " slide-title-rule" : ""}`} />
      {isTitle ? (
        <p className="slide-sub slide-chrome">{audience ? `面向 ${audience}` : boxed.bullets[0]}</p>
      ) : null}

      {boxed.boxes.map((box) => {
        const selectedBox = selected === box.id;
        const style = {
          left: `${box.x}%`,
          top: `${box.y}%`,
          width: `${box.w}%`,
          height: box.kind === "image" ? `${box.h}%` : undefined,
          minHeight: box.kind === "text" ? `${box.h || 8}%` : undefined,
          fontFamily: box.kind === "text" ? fontCss(box.fontFamily) : undefined,
          fontSize: box.kind === "text" ? `calc(${boxFontSize(box)} * 100cqw / 960)` : undefined,
        };

        if (box.kind === "image") {
          const hint = imageHintFor(boxed, box);
          return (
            <div
              key={box.id}
              data-box-id={box.id}
              data-kind="image"
              className={`slide-box slide-box-image${selectedBox ? " is-selected" : ""}${box.image ? " has-image" : ""}`}
              style={style}
              role={canEdit ? "button" : undefined}
              tabIndex={canEdit ? 0 : undefined}
              aria-label={canEdit ? `图片框：${hint}` : "本页图片"}
              onPointerDown={(event) => onBoxPointerDown(event, box)}
              onPointerMove={onBoxPointerMove}
              onPointerUp={(event) => onBoxPointerUp(event, box)}
              onPointerCancel={(event) => onBoxPointerUp(event, box)}
              onClick={(event) => event.stopPropagation()}
            >
              {box.image ? <img src={box.image} alt={hint} /> : <p className="slide-image-hint">{hint}</p>}
              {imageError && selectedBox ? <p className="slide-image-error">{imageError}</p> : null}
            </div>
          );
        }

        return (
          <div
            key={box.id}
            data-box-id={box.id}
            data-kind="text"
            className={`slide-box slide-box-copy${box.role === "title" ? " is-title" : ""}${box.role === "bullet" ? " is-bullet" : ""}${selectedBox ? " is-selected" : ""}${editing === box.id ? " is-editing" : ""}`}
            style={style}
            onPointerDown={(event) => onBoxPointerDown(event, box)}
            onPointerMove={onBoxPointerMove}
            onPointerUp={(event) => onBoxPointerUp(event, box)}
            onPointerCancel={(event) => onBoxPointerUp(event, box)}
            onClick={(event) => event.stopPropagation()}
            onDoubleClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              startEdit(box.id);
            }}
          >
            {box.role === "bullet" ? <span className="slide-box-dot" aria-hidden="true" /> : null}
            <EditableText
              value={box.text}
              editable={canEdit}
              selected={false}
              editing={editing === box.id}
              ariaLabel={box.role === "title" ? "幻灯片标题" : box.role === "bullet" ? "要点" : "文本框"}
              onSelect={() => selectBox(box.id)}
              onStartEdit={() => startEdit(box.id)}
              onCommit={(next) => commitText(box.id, next)}
            />
          </div>
        );
      })}

      {canEdit ? (
        <input
          ref={fileRef}
          className="slide-image-input"
          type="file"
          accept="image/*"
          onChange={onFileChange}
          onClick={(event) => event.stopPropagation()}
        />
      ) : null}
    </article>
  );
}
