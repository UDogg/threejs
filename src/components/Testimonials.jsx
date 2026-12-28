import React, { useRef } from "react";

import { funFacts, testimonials } from "../constants";
import { Draggable, gsap, MOTION, useGSAP } from "../lib/gsap";
import { tiltCards } from "../lib/tilt";
import Heading from "./Heading";

export default function Testimonials() {
  const root = useRef();
  const { contextSafe } = useGSAP(() => {
    tiltCards(gsap.utils.toArray(".fact, .quote", root.current));
    const mm = gsap.matchMedia();
    mm.add(MOTION, () => {
      gsap.from(".quote", {
        xPercent: 60, rotation: 8, autoAlpha: 0, stagger: 0.12, duration: 1.2, ease: "expo.out",
        scrollTrigger: { trigger: ".quotes", start: "top 80%" },
      });
      gsap.from(".fact", {
        y: 140, rotation: (i) => (i % 2 ? 14 : -14), autoAlpha: 0, stagger: 0.09, ease: "back.out(1.6)",
        scrollTrigger: { trigger: ".facts", start: "top 85%" },
      });
    });
    // Touch already swipes the row; this adds throwing it with a mouse.
    mm.add(`${MOTION} and (hover: hover)`, () => {
      const [drag] = Draggable.create(".quotes", { type: "scrollLeft", inertia: true, edgeResistance: 0.8, cursor: "grab", activeCursor: "grabbing" });
      return () => drag?.kill();
    });
  }, { scope: root });

  // Hovering a fact throws its emoji into the air.
  const burst = contextSafe((e) => {
    if (!window.matchMedia(MOTION).matches) return;
    const icon = e.currentTarget.querySelector(".fact-icon");
    if (!icon?.textContent || gsap.isTweening(icon)) return;
    gsap.fromTo(icon, { scale: 1.5, rotation: -20 }, { scale: 1, rotation: 0, duration: 0.9, ease: "elastic.out(1, 0.35)" });
    for (let i = 0; i < 9; i++) {
      const bit = document.createElement("span");
      bit.className = "fact-bit";
      bit.textContent = icon.textContent;
      icon.parentElement.appendChild(bit);
      gsap.to(bit, {
        duration: 1.5, ease: "none", rotation: gsap.utils.random(-300, 300), opacity: 0, onComplete: () => bit.remove(),
        physics2D: { velocity: gsap.utils.random(240, 480), angle: gsap.utils.random(-130, -50), gravity: 750 },
      });
    }
  });

  return (
    <section ref={root} id="testimonials" className="testimonials" data-opaque>
      <Heading>Kind words</Heading>
      <div className="quotes" tabIndex={0} role="group" aria-label="Testimonials, scrolls sideways" data-cursor="Drag">
        <div className="quotes-row">
        {testimonials.map((t) => (
          <figure key={t.name} className="quote">
            <blockquote>{t.testimonial}</blockquote>
            <figcaption>
              {t.image && <i className="quote-photo"><img src={t.image} alt="" loading="lazy" draggable="false" /></i>}
              <span><strong>{t.name}</strong>{t.designation}, {t.company}</span>
            </figcaption>
          </figure>
        ))}
        </div>
      </div>
      {funFacts.length > 0 && (
        <ul className="facts" aria-label="Fun facts">
          {funFacts.map((fact) => (
            <li key={fact.text} className="fact" onPointerEnter={burst}>
              <span className="fact-icon" aria-hidden="true">{fact.icon}</span>
              {fact.text}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
