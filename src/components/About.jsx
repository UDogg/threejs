import React, { useRef } from "react";

import { about, education, services } from "../constants";
import { eggs } from "../lib/eggs";
import { gsap, MOTION, SplitText, useGSAP } from "../lib/gsap";
import { DOCUMENTS } from "./PdfViewer";
import Magnetic from "./Magnetic";
import Meme from "./Meme";

export default function About({ onOpenDocument }) {
  const root = useRef();
  const timer = useRef();
  // The pointer works as a torch (see .about-meme); a moment of looking counts.
  const light = () => (timer.current ??= setTimeout(() => eggs.find("torch"), 1500));
  const dark = () => (clearTimeout(timer.current), (timer.current = undefined));
  useGSAP(() => {
    gsap.matchMedia().add(MOTION, () => {
      const split = SplitText.create(".about-text p", { type: "words" });
      gsap.from(split.words, {
        opacity: 0.35, stagger: 0.05, ease: "none",
        scrollTrigger: { trigger: ".about-text", start: "top 78%", end: "bottom 85%", scrub: true },
      });
      gsap.utils.toArray(".service").forEach((el, i) => {
        gsap.from(el, {
          xPercent: i % 2 ? 40 : -40, "--wdth": 62, ease: "none",
          scrollTrigger: { trigger: el, start: "top bottom", end: "top 55%", scrub: true },
        });
      });
      gsap.from(".school > *", {
        y: 50, autoAlpha: 0, stagger: 0.08, scrollTrigger: { trigger: ".school", start: "top 80%" },
      });
      return () => split.revert();
    });
  }, { scope: root });

  return (
    <section ref={root} id="about" className="about" data-stop="1" data-x="0.72" aria-label="About">
      <h2 className="sr-only">About</h2>
      <div className="card about-text" onPointerEnter={light} onPointerLeave={dark}>
        <Meme className="about-meme" aria-hidden="true" />
        {about.text.split(/\n+/).map((paragraph, i) => <p key={i}>{paragraph}</p>)}
        <Magnetic as="button" onClick={() => onOpenDocument(DOCUMENTS.resume)}>Read my resume</Magnetic>
      </div>
      <ul className="services" style={{ "--letters": Math.max(...services.map((s) => s.title.length)) }} aria-label="What I do">
        {services.map((service) => <li key={service.title} className="service">{service.title}</li>)}
      </ul>
      {education.map((item) => (
        <div key={item.school} className="card school">
          <h3>{item.school}</h3>
          <p>{item.degree}</p>
          <p>{[item.date, item.location].filter(Boolean).join(", ")}</p>
          {item.note && item.note.split(/\n+/).map((line, i) => <p key={i} className="quiet">{line}</p>)}
        </div>
      ))}
    </section>
  );
}
