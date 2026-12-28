import React, { useRef } from "react";

import { gsap, useGSAP } from "../lib/gsap";

// A link or button that leans towards the pointer.
export default function Magnetic({ as: Tag = "a", className = "", children, ...props }) {
  const ref = useRef();
  useGSAP(() => {
    gsap.matchMedia().add("(hover: hover) and (prefers-reduced-motion: no-preference)", () => {
      const el = ref.current;
      const x = gsap.quickTo(el, "x", { duration: 0.6, ease: "elastic.out(1, 0.4)" });
      const y = gsap.quickTo(el, "y", { duration: 0.6, ease: "elastic.out(1, 0.4)" });
      const move = (e) => {
        const box = el.getBoundingClientRect();
        x((e.clientX - box.left - box.width / 2) * 0.35);
        y((e.clientY - box.top - box.height / 2) * 0.35);
      };
      const leave = () => (x(0), y(0));
      el.addEventListener("pointermove", move);
      el.addEventListener("pointerleave", leave);
      return () => {
        el.removeEventListener("pointermove", move);
        el.removeEventListener("pointerleave", leave);
      };
    });
  });
  return <Tag ref={ref} className={`button ${className}`} {...props}>{children}</Tag>;
}
