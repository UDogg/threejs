import React, { lazy, Suspense, useRef } from "react";

import { skills, technologies } from "../constants";
import { gsap, MOTION, reducedMotion, ScrollTrigger, useGSAP } from "../lib/gsap";
import ErrorBoundary from "./ErrorBoundary";
import Heading from "./Heading";

const Balls = lazy(() => import("./Balls"));

const half = Math.ceil(technologies.length / 2);
const belts = [technologies.slice(0, half), technologies.slice(half)].filter((b) => b.length);

export default function Skills() {
  const root = useRef();
  useGSAP(() => {
    gsap.matchMedia().add(MOTION, () => {
      const loops = gsap.utils.toArray(".belt-run").map((run, i) => {
        const loop = gsap.fromTo(run, { xPercent: i % 2 ? -50 : 0 }, { xPercent: i % 2 ? 0 : -50, duration: 26, ease: "none", repeat: -1 });
        return loop.totalTime(loop.duration() * 100); // room to run backwards
      });
      // Scrolling drives the belts: faster with speed, reversed when going up.
      const speed = { value: 1 };
      const set = () => loops.forEach((loop) => loop.timeScale(speed.value));
      ScrollTrigger.create({
        trigger: root.current, start: "top bottom", end: "bottom top",
        onToggle: (self) => loops.forEach((loop) => loop.paused(!self.isActive)),
        onUpdate: (self) => {
          const push = gsap.utils.clamp(-9, 9, self.getVelocity() / 220);
          gsap.timeline({ defaults: { onUpdate: set, overwrite: true } })
            .to(speed, { value: push || self.direction, duration: 0.2 })
            .to(speed, { value: self.direction, duration: 1.2 });
        },
      });
      gsap.utils.toArray(".skill").forEach((group) => {
        gsap.from(group.querySelectorAll("li"), {
          autoAlpha: 0, y: 24, rotation: () => gsap.utils.random(-14, 14), duration: 0.6, ease: "back.out(2)",
          stagger: { amount: 0.5, from: "random" }, scrollTrigger: { trigger: group, start: "top 85%" },
        });
      });
    });
  }, { scope: root });

  return (
    <section ref={root} id="skills" className="skills" data-opaque>
      <Heading>Skills</Heading>
      {!reducedMotion() && <ErrorBoundary><Suspense fallback={<div className="balls" />}><Balls /></Suspense></ErrorBoundary>}
      <div className="belts">
        {belts.map((belt, i) => (
          <div key={i} className="belt">
            <div className="belt-run">
              {[0, 1, 2, 3].map((copy) => (
                <ul key={copy} aria-hidden={copy > 0 || undefined}>
                  {belt.map((tech) => <li key={tech.name}><img src={tech.icon} alt="" loading="lazy" />{tech.name}</li>)}
                </ul>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="skill-groups">
        {skills.map((group) => (
          <div key={group.name} className="skill">
            <h3>{group.name}</h3>
            <ul>{group.items.map((item) => <li key={item}>{item}</li>)}</ul>
          </div>
        ))}
      </div>
    </section>
  );
}
