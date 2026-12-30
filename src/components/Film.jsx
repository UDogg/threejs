import React, { useEffect, useRef } from "react";

/* The opening film, played over the portfolio. It is the page at /opening/ in a
   frame, so its models and music are only fetched by those who ask for them. */
export default function Film({ onClose }) {
  const dialog = useRef();
  const frame = useRef();

  useEffect(() => {
    dialog.current.showModal();
    // The film's own "portfolio" links and its Escape key ask to be closed.
    const hear = (e) => {
      if (e.origin === window.location.origin && e.source === frame.current?.contentWindow && e.data === "film:close") onClose();
    };
    window.addEventListener("message", hear);
    return () => window.removeEventListener("message", hear);
  }, []);

  return (
    <dialog ref={dialog} className="film" aria-label="Opening film" onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <iframe ref={frame} src="/opening/" title="Opening film" allow="autoplay" onLoad={() => frame.current?.focus()} />
    </dialog>
  );
}
