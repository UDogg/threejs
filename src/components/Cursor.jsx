import React, { useRef } from "react";

import { gsap, useGSAP } from "../lib/gsap";

// A ring that trails the normal cursor and grows over links. Elements with
// data-cursor show that word inside it.
export default function Cursor() {
  const ref = useRef();
  const trail = useRef();
  useGSAP(() => {
    gsap.matchMedia().add("(hover: hover) and (prefers-reduced-motion: no-preference)", () => {
      const el = ref.current;
      gsap.set(el, { xPercent: -50, yPercent: -50, scale: 0 });
      const x = gsap.quickTo(el, "x", { duration: 0.45 });
      const y = gsap.quickTo(el, "y", { duration: 0.45 });
      // The trail from the first site: each dot is a little later than the last.
      const dots = gsap.utils.toArray(trail.current.children).map((dot, i) => {
        gsap.set(dot, { xPercent: -50, yPercent: -50, scale: 0 });
        const duration = 0.12 + i * 0.045;
        return { dot, x: gsap.quickTo(dot, "x", { duration }), y: gsap.quickTo(dot, "y", { duration }) };
      });
      const rest = gsap.delayedCall(0.25, () => gsap.to(trail.current.children, { scale: 0, duration: 0.4, overwrite: "auto" })).pause();
      const move = (e) => {
        dots.forEach(({ dot, x, y }, i) => {
          x(e.clientX);
          y(e.clientY);
          gsap.set(dot, { scale: 1 - i / dots.length });
        });
        rest.restart(true);
        x(e.clientX);
        y(e.clientY);
        const label = e.buttons ? "" : e.target.closest?.("[data-cursor]")?.dataset.cursor ?? "";
        const link = e.target.closest?.("a, button");
        if (el.textContent !== label) el.textContent = label;
        gsap.to(el, { scale: label ? 1 : link ? 0.6 : 0.3, duration: 0.35, overwrite: "auto" });
        el.classList.toggle("has-label", Boolean(label));
      };
      const leave = () => gsap.to(el, { scale: 0, duration: 0.3, overwrite: "auto" });
      window.addEventListener("pointermove", move);
      document.documentElement.addEventListener("pointerleave", leave);
      return () => {
        window.removeEventListener("pointermove", move);
        document.documentElement.removeEventListener("pointerleave", leave);
      };
    });
  });
  return (
    <>
      <div ref={trail} className="trail" aria-hidden="true">{Array.from({ length: 12 }, (_, i) => <i key={i} />)}</div>
      <div ref={ref} className="cursor" aria-hidden="true" />
    </>
  );
}
