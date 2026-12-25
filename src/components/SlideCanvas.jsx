export default function SlideCanvas({ page, index, audience }) {
  const isTitle = index === 0;

  return (
    <article className={`slide-canvas ${isTitle ? "slide-title" : "slide-content"}`}>
      <div className="slide-inner">
        {isTitle ? (
          <>
            <p className="slide-kicker">演示文稿</p>
            <h2 className="slide-heading">{page.title}</h2>
            <div className="slide-rule" />
            <p className="slide-sub">{audience ? `面向 ${audience}` : page.bullets?.[0]}</p>
            <ul className="slide-bullets" style={{ marginTop: "1.4em" }}>
              {(page.bullets || []).slice(0, 3).map((bullet) => (
                <li key={bullet} style={{ color: "#e7e5e4" }}>
                  {bullet}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <p className="slide-kicker">第 {index + 1} 页</p>
            <div className="slide-rule" />
            <h2 className="slide-heading">{page.title}</h2>
            <div className="slide-body">
              <ul className="slide-bullets">
                {(page.bullets || []).map((bullet, bulletIndex) => (
                  <li key={`${bulletIndex}-${bullet}`}>{bullet}</li>
                ))}
              </ul>
              <div className="slide-image-slot" aria-label="图片占位">
                此处可添加图片
              </div>
            </div>
          </>
        )}
      </div>
    </article>
  );
}
