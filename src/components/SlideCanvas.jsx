import { useEffect, useRef, useState } from "react";
import { readImageFile } from "../lib/readImage.js";

function imageHintFor(page) {
  const hint = String(page?.imageHint || "").trim();
  if (hint) return hint;
  const title = String(page?.title || "").trim();
  return title ? `适合搭配「${title}」的现场照片或示意图` : "适合本页内容的现场照片或示意图";
}

function EditableText({
  as: Tag = "div",
  className,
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
    return <Tag className={className}>{value}</Tag>;
  }

  return (
    <Tag
      ref={ref}
      className={`${className} slide-edit${selected ? " is-selected" : ""}${editing ? " is-editing" : ""}`}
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
    </Tag>
  );
}

export default function SlideCanvas({ page, index, audience, editable = false, compact = false, onChange }) {
  const isTitle = index === 0;
  const [selected, setSelected] = useState("");
  const [editing, setEditing] = useState("");
  const [imageError, setImageError] = useState("");
  const fileRef = useRef(null);
  const canEdit = editable && !compact;
  const bullets = page?.bullets || [];

  useEffect(() => {
    setSelected("");
    setEditing("");
    setImageError("");
  }, [index, page?.title]);

  function selectField(field) {
    setEditing("");
    setSelected(field);
  }

  function startEdit(field) {
    setSelected(field);
    setEditing(field);
  }

  function commitTitle(next) {
    setEditing("");
    if (next !== page.title) onChange?.({ title: next });
  }

  function commitBullet(bulletIndex, next) {
    setEditing("");
    if (next === bullets[bulletIndex]) return;
    const nextBullets = [...bullets];
    nextBullets[bulletIndex] = next;
    onChange?.({ bullets: nextBullets });
  }

  async function onImageClick(event) {
    event.stopPropagation();
    if (!canEdit) return;
    if (selected !== "image") {
      setEditing("");
      setSelected("image");
      return;
    }
    fileRef.current?.click();
  }

  async function onFileChange(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const image = await readImageFile(file);
      setImageError("");
      onChange?.({ image });
    } catch (error) {
      setImageError(error.message || "图片上传失败。");
    }
  }

  return (
    <article
      className={`slide-canvas ${isTitle ? "slide-title" : "slide-content"}${compact ? " slide-compact" : ""}`}
      onClick={() => {
        if (!canEdit) return;
        setSelected("");
        setEditing("");
      }}
    >
      <div className="slide-inner">
        {isTitle ? (
          <>
            <p className="slide-kicker">演示文稿</p>
            <EditableText
              as="h2"
              className="slide-heading"
              value={page.title}
              editable={canEdit}
              selected={selected === "title"}
              editing={editing === "title"}
              ariaLabel="幻灯片标题"
              onSelect={() => selectField("title")}
              onStartEdit={() => startEdit("title")}
              onCommit={commitTitle}
            />
            <div className="slide-rule" />
            <p className="slide-sub">{audience ? `面向 ${audience}` : bullets[0]}</p>
            <ul className="slide-bullets" style={{ marginTop: "1.4em" }}>
              {bullets.map((bullet, bulletIndex) => (
                <li key={bulletIndex} style={{ color: "#e7e5e4" }}>
                  <EditableText
                    as="span"
                    className="slide-bullet-text"
                    value={bullet}
                    editable={canEdit}
                    selected={selected === `bullet-${bulletIndex}`}
                    editing={editing === `bullet-${bulletIndex}`}
                    ariaLabel={`要点 ${bulletIndex + 1}`}
                    onSelect={() => selectField(`bullet-${bulletIndex}`)}
                    onStartEdit={() => startEdit(`bullet-${bulletIndex}`)}
                    onCommit={(next) => commitBullet(bulletIndex, next)}
                  />
                </li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <div className="slide-rule" />
            <EditableText
              as="h2"
              className="slide-heading"
              value={page.title}
              editable={canEdit}
              selected={selected === "title"}
              editing={editing === "title"}
              ariaLabel="幻灯片标题"
              onSelect={() => selectField("title")}
              onStartEdit={() => startEdit("title")}
              onCommit={commitTitle}
            />
            <div className="slide-body">
              <ul className="slide-bullets">
                {bullets.map((bullet, bulletIndex) => (
                  <li key={bulletIndex}>
                    <EditableText
                      as="span"
                      className="slide-bullet-text"
                      value={bullet}
                      editable={canEdit}
                      selected={selected === `bullet-${bulletIndex}`}
                      editing={editing === `bullet-${bulletIndex}`}
                      ariaLabel={`要点 ${bulletIndex + 1}`}
                      onSelect={() => selectField(`bullet-${bulletIndex}`)}
                      onStartEdit={() => startEdit(`bullet-${bulletIndex}`)}
                      onCommit={(next) => commitBullet(bulletIndex, next)}
                    />
                  </li>
                ))}
              </ul>
              <div
                className={`slide-image-slot${selected === "image" && canEdit ? " is-selected" : ""}${page.image ? " has-image" : ""}`}
                role={canEdit ? "button" : undefined}
                tabIndex={canEdit ? 0 : undefined}
                aria-label={canEdit ? `图片区域：${imageHintFor(page)}` : "本页图片"}
                onClick={onImageClick}
                onKeyDown={(event) => {
                  if (!canEdit) return;
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onImageClick(event);
                  }
                }}
              >
                {page.image ? (
                  <img src={page.image} alt={imageHintFor(page)} />
                ) : (
                  <p className="slide-image-hint">{imageHintFor(page)}</p>
                )}
                {imageError ? <p className="slide-image-error">{imageError}</p> : null}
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
              </div>
            </div>
          </>
        )}
      </div>
    </article>
  );
}
