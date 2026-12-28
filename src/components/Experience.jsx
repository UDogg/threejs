import React, { useRef } from "react";

import { experiences } from "../constants";
import { DESKTOP, gsap, MOTION, useGSAP } from "../lib/gsap";
import Heading from "./Heading";

export default function Experience() {
  const root = useRef();
  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add(MOTION, () => {
      gsap.from(".wire path", {
        drawSVG: "0%", ease: "none",
        scrollTrigger: { trigger: ".jobs", start: "top 65%", end: "bottom 65%", scrub: true },
      });
      gsap.utils.toArray(".job").forEach((job) => {
        const reveal = gsap.timeline({ scrollTrigger: { trigger: job, start: "top 72%" } });
        reveal
          .from(job.querySelector(".job-logo"), { scale: 0, rotation: -120, ease: "back.out(1.8)" })
          .from(job.querySelectorAll("h3, .job-meta"), { y: 40, autoAlpha: 0, stagger: 0.08 }, 0.1)
          .from(job.querySelectorAll("li"), { x: 60, autoAlpha: 0, stagger: 0.07 }, 0.2);
      });
    });
    mm.add(DESKTOP, () => {
      gsap.timeline({
        scrollTrigger: { trigger: root.current, start: "top top", end: "bottom bottom", pin: ".work-title", pinSpacing: false },
      });
    });
  }, { scope: root });

  return (
    <section ref={root} id="work" className="work" data-stop="2" data-x="-0.52">
      <div className="work-title"><Heading>Work</Heading></div>
      <ol className="jobs">
        <svg className="wire" aria-hidden="true" preserveAspectRatio="none" viewBox="0 0 2 100"><path d="M1 0V100" vectorEffect="non-scaling-stroke" /></svg>
        {experiences.map((job, i) => (
          <li key={i} className="job">
            <div className="job-logo" style={{ background: job.iconBg || "#383E56" }}>
              {job.icon ? <img src={job.icon} alt="" /> : <span aria-hidden="true">{job.company_name.charAt(0)}</span>}
            </div>
            <div className="card">
            <h3>{job.title}</h3>
            <p className="job-meta">{job.company_name}<br />{job.date}</p>
            <ul>{job.points.map((point, j) => <li key={j}>{point}</li>)}</ul>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
