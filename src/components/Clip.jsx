import React, { useEffect, useRef, useState } from "react";

import { reducedMotion } from "../lib/gsap";

// A silent, looping recording that only loads and plays while it is on screen.
export default function Clip({ video, image, title }) {
  const ref = useRef();
  const [paused, setPaused] = useState(reducedMotion);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => (entry.isIntersecting && !paused ? el.play().catch(() => {}) : el.pause()),
      { threshold: 0.3 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [paused]);

  if (!video) {
    return image ? <img src={image} alt="" loading="lazy" /> : <div className="cover" aria-hidden="true">{title}</div>;
  }
  return (
    <>
      <video ref={ref} src={video} poster={image || undefined} muted loop playsInline preload="none" aria-label={`Recording of ${title} running`} />
      <button className="clip-toggle" onClick={() => setPaused(!paused)} aria-label={`${paused ? "Play" : "Pause"} the ${title} recording`}>
        {paused ? "Play" : "Pause"}
      </button>
    </>
  );
}
