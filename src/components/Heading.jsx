import React, { useRef } from "react";

import { gsap, MOTION, SplitText, useGSAP } from "../lib/gsap";

// Section title: the letters rise out of a mask while the typeface widens.
export default function Heading({ children, className = "" }) {
  const ref = useRef();
  useGSAP(() => {
    gsap.matchMedia().add(MOTION, () => {
      const split = SplitText.create(ref.current, { type: "words,chars", mask: "words" });
      gsap.from(split.chars, {
        yPercent: 110, "--wdth": 62, duration: 1.1, ease: "expo.out", stagger: 0.03,
        scrollTrigger: { trigger: ref.current, start: "top 85%" },
      });
      return () => split.revert();
    });
  });
  return <h2 ref={ref} className={`heading ${className}`}>{children}</h2>;
}
