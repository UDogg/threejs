import React, { useRef } from "react";

import { gsap, reducedMotion, useGSAP } from "../lib/gsap";

// Counts to 90 by itself, then finishes when the machine is ready.
export default function Preloader({ ready, onDone }) {
  const root = useRef();
  const number = useRef();
  const count = useRef({ value: 0 });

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
      .to(number.current, { yPercent: -110, duration: 0.6, ease: "machine" })
      .add(onDone, "-=0.15")
      .to(".preloader-col", { scaleY: 0, duration: 0.9, ease: "machine", stagger: { each: 0.07, from: "center" } }, "<");
  }, { scope: root, dependencies: [ready] });

  if (ready && reducedMotion()) return null;
  return (
    <div ref={root} className="preloader" role="status" aria-label="Loading">
      {Array.from({ length: 5 }, (_, i) => <i key={i} className="preloader-col" />)}
      <div className="preloader-count" aria-hidden="true"><span ref={number}>0</span></div>
    </div>
  );
}
