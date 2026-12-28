import React, { useEffect, useRef, useState } from "react";

import { RESUME_URL } from "../constants";
import { gsap, reducedMotion, useGSAP } from "../lib/gsap";
import { lockScroll } from "../lib/scroll";

export const DOCUMENTS = {
  resume: { title: "Resume", url: RESUME_URL, downloadName: "utkarsh_resume.pdf" },
  diploma: {
    title: "Penn State Diploma",
    url: "https://bafybeihz7ja3t3zbhfounoomyb6ystzwbmnwasql6hvrtv6ucgwcuylfkm.ipfs.w3s.link/degree.pdf",
    downloadName: "utkarsh_diploma_pennstate.pdf",
    validateUrl: "https://www.registrar.psu.edu/graduation/diplomas/cediploma/validate",
  },
};

const PDFJS = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174";
let pdfjs;
const loadPdfjs = () =>
  (pdfjs ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = `${PDFJS}/pdf.min.js`;
    script.onload = () => {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = `${PDFJS}/pdf.worker.min.js`;
      resolve(window.pdfjsLib);
    };
    script.onerror = () => {
      pdfjs = undefined;
      reject(new Error("Could not load the PDF viewer"));
    };
    document.head.appendChild(script);
  }));

export default function PdfViewer({ doc, onClose }) {
  const dialog = useRef();
  const canvas = useRef();
  const [pdf, setPdf] = useState(null);
  const [page, setPage] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [failed, setFailed] = useState(false);

  const { contextSafe } = useGSAP(() => {
    dialog.current.showModal();
    if (reducedMotion()) return;
    gsap.fromTo(dialog.current, { clipPath: "inset(100% 0% 0% 0%)" }, { clipPath: "inset(0% 0% 0% 0%)", duration: 0.8, ease: "machine" });
    gsap.from(".pdf-page", { y: 120, autoAlpha: 0, delay: 0.35 });
  }, { scope: dialog });

  const close = contextSafe(() => {
    if (reducedMotion()) return onClose();
    gsap.to(dialog.current, { clipPath: "inset(0% 0% 100% 0%)", duration: 0.55, ease: "machine", onComplete: onClose });
  });

  useEffect(() => {
    lockScroll(true);
    return () => lockScroll(false);
  }, []);

  useEffect(() => {
    let current = true;
    let task;
    loadPdfjs()
      .then((lib) => (task = lib.getDocument(doc.url)).promise)
      .then((loaded) => current && setPdf(loaded))
      .catch((error) => {
        console.error(error);
        if (current) setFailed(true);
      });
    return () => {
      current = false;
      task?.destroy();
    };
  }, [doc]);

  useEffect(() => {
    if (!pdf) return;
    let render;
    let current = true;
    pdf.getPage(page).then((loaded) => {
      if (!current || !canvas.current) return;
      const viewport = loaded.getViewport({ scale: 1.5 * (window.devicePixelRatio || 1), rotation });
      canvas.current.width = viewport.width;
      canvas.current.height = viewport.height;
      render = loaded.render({ canvasContext: canvas.current.getContext("2d"), viewport });
      render.promise.catch(() => {}); // Cancelled by a newer page or rotation.
    });
    return () => {
      current = false;
      render?.cancel();
    };
  }, [pdf, page, rotation]);

  return (
    <dialog
      ref={dialog}
      className="pdf"
      aria-label={doc.title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <header>
        <strong>{doc.title}</strong>
        <button onClick={close}>Close</button>
      </header>
      <div className="pdf-page">
        {failed ? (
          <p>This document could not be shown here. <a href={doc.url} target="_blank" rel="noopener noreferrer">Open it in a new tab</a>.</p>
        ) : pdf ? (
          <canvas ref={canvas} />
        ) : (
          <p role="status">Loading…</p>
        )}
      </div>
      <footer>
        {pdf && (
          <>
            <span>Page {page} of {pdf.numPages}</span>
            {pdf.numPages > 1 && (
              <>
                <button onClick={() => setPage(page - 1)} disabled={page <= 1}>Previous</button>
                <button onClick={() => setPage(page + 1)} disabled={page >= pdf.numPages}>Next</button>
              </>
            )}
            <button onClick={() => setRotation((rotation + 90) % 360)}>Rotate</button>
          </>
        )}
        <a href={doc.url} download={doc.downloadName}>Download</a>
        {doc.validateUrl && <a href={doc.validateUrl} target="_blank" rel="noopener noreferrer">Validate with Penn State</a>}
      </footer>
    </dialog>
  );
}
