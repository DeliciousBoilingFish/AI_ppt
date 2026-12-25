import { useEffect } from "react";
import SlideCanvas from "./SlideCanvas.jsx";

export default function PresentOverlay({ pages, index, audience, onIndex, onClose }) {
  useEffect(() => {
    function onKey(event) {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowRight" || event.key === " ") {
        event.preventDefault();
        onIndex(Math.min(pages.length - 1, index + 1));
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        onIndex(Math.max(0, index - 1));
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, onClose, onIndex, pages.length]);

  const page = pages[index];

  return (
    <div className="present-root fixed inset-0 z-50 flex items-center justify-center">
      <SlideCanvas page={page} index={index} audience={audience} />
      <div className="absolute bottom-5 left-0 right-0 flex items-center justify-center gap-3 text-sm text-stone-200">
        <button
          type="button"
          className="rounded-full bg-white/10 px-3 py-1"
          onClick={() => onIndex(Math.max(0, index - 1))}
        >
          上一页
        </button>
        <span>
          {index + 1} / {pages.length}
        </span>
        <button
          type="button"
          className="rounded-full bg-white/10 px-3 py-1"
          onClick={() => onIndex(Math.min(pages.length - 1, index + 1))}
        >
          下一页
        </button>
        <button type="button" className="rounded-full bg-white/10 px-3 py-1" onClick={onClose}>
          退出
        </button>
      </div>
    </div>
  );
}
