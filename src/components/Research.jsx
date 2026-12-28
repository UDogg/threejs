import React, { useRef } from "react";

import { research } from "../constants";
import { gsap, MOTION, SplitText, useGSAP } from "../lib/gsap";
import Clip from "./Clip";
import Heading from "./Heading";

export default function Research() {
  const root = useRef();
  useGSAP(() => {
    gsap.matchMedia().add(MOTION, () => {
      const splits = gsap.utils.toArray(".paper").map((paper) => {
        const split = SplitText.create(paper.querySelector("h3"), { type: "lines", mask: "lines" });
        gsap.timeline({ scrollTrigger: { trigger: paper, start: "top 78%" } })
          .from(paper.querySelector(".paper-rule"), { scaleX: 0, duration: 1.2, ease: "machine" })
          .from(split.lines, { yPercent: 110, stagger: 0.08 }, 0.2)
          .from(paper.querySelectorAll("p, a, .paper-clip"), { y: 40, autoAlpha: 0, stagger: 0.1 }, 0.35);
        return split;
      });
      return () => splits.forEach((s) => s.revert());
    });
  }, { scope: root });

  return (
    <section ref={root} id="research" className="research" data-stop="3" data-x="0.74">
      <Heading>Research</Heading>
      {research.map((item) => (
        <article key={item.title} className="card paper">
          <i className="paper-rule" aria-hidden="true" />
          <h3>{item.title}</h3>
          {item.video && <div className="paper-clip"><Clip {...item} /></div>}
          <p>{item.description}</p>
          {item.link && <a href={item.link} target="_blank" rel="noopener noreferrer">{item.link.replace(/^https?:\/\//, "")}</a>}
        </article>
      ))}
    </section>
  );
}
