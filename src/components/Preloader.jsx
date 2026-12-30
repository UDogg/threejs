import React, { useEffect, useRef, useState } from "react";

import { gsap, reducedMotion, useGSAP } from "../lib/gsap";
import Glyph from "./Glyph";

// What the page waits for. The browser's own list of finished downloads says
// which have arrived, so the messages are true.
const ASSETS = [
  { name: "typeface", glyph: "type", file: /archivo.*\.woff2/i },
  { name: "3D engine", glyph: "engine", file: /Machine/ },
  { name: "computer", glyph: "computer", file: /pc\.glb/ },
  { name: "planet", glyph: "planet", file: /planet\.glb/ },
];

function useArrived() {
  const [arrived, setArrived] = useState([]);
  useEffect(() => {
    if (!window.PerformanceObserver) return;
    const observer = new PerformanceObserver((list) => {
      const files = list.getEntries().map((entry) => entry.name);
      setArrived((now) => [...now, ...ASSETS.map((a) => a.name).filter((name, i) => !now.includes(name) && files.some((f) => ASSETS[i].file.test(f)))]);
    });
    observer.observe({ type: "resource", buffered: true });
    return () => observer.disconnect();
  }, []);
  return arrived;
}

// Counts to 90 by itself, then finishes when the machine is ready.
export default function Preloader({ ready, onDone }) {
  const root = useRef();
  const number = useRef();
  const count = useRef({ value: 0 });
  const arrived = useArrived();
  const waiting = ASSETS.find((asset) => !arrived.includes(asset.name));

  const { contextSafe } = useGSAP(() => {
    gsap.to(count.current, { value: 90, duration: 3.5, ease: "power2.out", onUpdate: show });
  }, { scope: root });

  const show = () => {
    if (number.current) number.current.textContent = Math.round(count.current.value);
  };

  useGSAP(() => {
    if (!ready) return;
    if (reducedMotion()) return onDone();
    gsap.timeline({ onComplete: contextSafe(() => (root.current.style.display = "none")) })
      .to(count.current, { value: 100, duration: 0.5, overwrite: true, onUpdate: show })
      .to(".preloader-text", { autoAlpha: 0, y: -30, duration: 0.4 }, 0.35)
      .to(number.current, { yPercent: -110, duration: 0.6, ease: "machine" }, 0.5)
      .add(onDone, "-=0.15")
      .to(".preloader-col", { scaleY: 0, duration: 0.9, ease: "machine", stagger: { each: 0.07, from: "center" } }, "<");
  }, { scope: root, dependencies: [ready] });

  if (ready && reducedMotion()) return null;
  return (
    <div ref={root} className="preloader">
      {Array.from({ length: 5 }, (_, i) => <i key={i} className="preloader-col" />)}
      <div className="preloader-text" role="status">
        <p>Loading assets</p>
        <p className="preloader-now">{ready ? "Ready" : waiting ? `Fetching the ${waiting.name}` : "Putting the machine together"}</p>
        <ul aria-hidden="true">
          {ASSETS.map(({ name, glyph }) => <li key={name} className={arrived.includes(name) ? "is-in" : ""}><Glyph name={glyph} />{name}</li>)}
        </ul>
      </div>
      <div className="preloader-count" aria-hidden="true"><span ref={number}>0</span></div>
    </div>
  );
}
