import React, { useRef } from "react";

import { gsap, useGSAP } from "../lib/gsap";

// A ring that trails the normal cursor and grows over links. Elements with
// data-cursor show that word inside it.
export default function Cursor() {
  const ref = useRef();
  useGSAP(() => {
    gsap.matchMedia().add("(hover: hover) and (prefers-reduced-motion: no-preference)", () => {
      const el = ref.current;
      gsap.set(el, { xPercent: -50, yPercent: -50, scale: 0 });
      const x = gsap.quickTo(el, "x", { duration: 0.45 });
      const y = gsap.quickTo(el, "y", { duration: 0.45 });
      const move = (e) => {
        x(e.clientX);
        y(e.clientY);
        const label = e.target.closest?.("[data-cursor]")?.dataset.cursor ?? "";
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
  return <div ref={ref} className="cursor" aria-hidden="true" />;
}
