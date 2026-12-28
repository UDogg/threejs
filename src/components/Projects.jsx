import React, { useRef } from "react";

import { contact, projects } from "../constants";
import { DESKTOP, gsap, MOTION, ScrollSmoother, useGSAP } from "../lib/gsap";
import { stories } from "../lib/stories";
import { tiltCards } from "../lib/tilt";
import Clip from "./Clip";
import Heading from "./Heading";

const filmed = projects.filter((p) => p.video);
const others = projects.filter((p) => !p.video);

const linkLabel = (url) => (url.startsWith("https://github.com/") ? "View the code" : "Open it");

function Panel({ project }) {
  return (
    <article className="panel">
      <div className="panel-frame"><div className="panel-media"><Clip {...project} title={project.name} /></div></div>
      <div className="panel-text">
        <h3>{project.name}</h3>
        <div>
          <p>{project.description}</p>
          <p className="tags">{project.tags.join(", ")}</p>
          <p className="panel-links">
          {project.source_code_link && (
            <a href={project.source_code_link} target="_blank" rel="noopener noreferrer" aria-label={`${linkLabel(project.source_code_link)}: ${project.name}`}>
              {linkLabel(project.source_code_link)}
            </a>
          )}
          {stories[project.name] && <a href={stories[project.name]} aria-label={`Read the story of ${project.name}`}>Read the story</a>}
          </p>
        </div>
      </div>
    </article>
  );
}

function OtherProjects() {
  const root = useRef();
  const preview = useRef();
  const strip = useRef();

  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add(MOTION, () => {
      gsap.utils.toArray(".row").forEach((row) =>
        gsap.from(row, { y: 60, autoAlpha: 0, scrollTrigger: { trigger: row, start: "top 92%" } })
      );
    });
    // A picture follows the pointer down the list and rolls to each project.
    mm.add(`${DESKTOP} and (hover: hover)`, () => {
      const list = root.current.querySelector(".rows");
      gsap.set(preview.current, { xPercent: -50, yPercent: -50, scale: 0 });
      const x = gsap.quickTo(preview.current, "x", { duration: 0.6 });
      const y = gsap.quickTo(preview.current, "y", { duration: 0.6 });
      const tilt = gsap.quickTo(preview.current, "rotation", { duration: 0.6 });
      const move = (e) => {
        const box = root.current.getBoundingClientRect();
        x(e.clientX - box.left);
        y(e.clientY - box.top);
        tilt(gsap.utils.clamp(-12, 12, e.movementX));
        const row = e.target.closest(".row");
        if (row) {
          gsap.to(strip.current, { yPercent: (-100 / others.length) * row.dataset.index, duration: 0.6, ease: "machine", overwrite: "auto" });
        }
      };
      const enter = () => gsap.to(preview.current, { scale: 1, duration: 0.5, overwrite: "auto" });
      const leave = () => gsap.to(preview.current, { scale: 0, duration: 0.35, overwrite: "auto" });
      list.addEventListener("pointermove", move);
      list.addEventListener("pointerenter", enter);
      list.addEventListener("pointerleave", leave);
      return () => {
        list.removeEventListener("pointermove", move);
        list.removeEventListener("pointerenter", enter);
        list.removeEventListener("pointerleave", leave);
      };
    });
  }, { scope: root });

  if (!others.length) return null;
  return (
    <div ref={root} className="others">
      <h3 className="others-title">More projects</h3>
      <ul className="rows">
        {others.map((project, i) => {
          const Tag = project.source_code_link ? "a" : "div";
          const link = project.source_code_link && { href: project.source_code_link, target: "_blank", rel: "noopener noreferrer" };
          return (
            <li key={project.name} className="row" data-index={i}>
              <Tag {...link}>
                <strong>{project.name}</strong>
                <span>{project.description}</span>
                <span className="tags">{project.tags.join(", ")}</span>
              </Tag>
            </li>
          );
        })}
      </ul>
      <div ref={preview} className="preview" aria-hidden="true">
        <div ref={strip}>
          {others.map((p) => (
            <div key={p.name} className="preview-item">
              {p.image ? <img src={p.image} alt="" loading="lazy" /> : <div className="cover">{p.name}</div>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// The conveyor from the first site, pushed along by scrolling.
function Conveyor() {
  const ref = useRef();
  useGSAP(() => {
    gsap.matchMedia().add(MOTION, () => {
      gsap.fromTo(ref.current.firstChild, { xPercent: 0 }, { xPercent: -50, duration: 24, ease: "none", repeat: -1 });
      gsap.fromTo(ref.current, { "--wdth": 62, skewX: -10 }, {
        "--wdth": 125, skewX: 0, ease: "none", scrollTrigger: { trigger: ref.current, start: "top bottom", end: "top 35%", scrub: true },
      });
    });
  });
  const phrase = "Check out my GitHub profile for more exciting projects!";
  return (
    <a ref={ref} className="conveyor" href={contact.github} target="_blank" rel="noopener noreferrer" aria-label={phrase} data-cursor="Open">
      <span aria-hidden="true">{[0, 1, 2, 3].map((i) => <b key={i}>{phrase}</b>)}</span>
    </a>
  );
}

export default function Projects() {
  const root = useRef();

  useGSAP(() => {
    tiltCards(".panel", 5);
    const mm = gsap.matchMedia();

    // Desktop: the section pins and the reel runs sideways.
    mm.add(DESKTOP, () => {
      const track = root.current.querySelector(".track");
      const distance = () => track.scrollWidth - window.innerWidth;
      const skew = gsap.quickTo(".panel-frame", "skewX", { duration: 0.5 });
      const reel = gsap.to(track, {
        x: () => -distance(), ease: "none",
        scrollTrigger: {
          trigger: ".reel", start: "top top", end: () => `+=${distance()}`, pin: true, scrub: true, invalidateOnRefresh: true,
          onUpdate: (self) => skew(gsap.utils.clamp(-7, 7, self.getVelocity() / -350)),
        },
      });
      const settle = () => skew(0);
      gsap.ticker.add(settleWhenIdle);
      function settleWhenIdle() {
        if (Math.abs(reel.scrollTrigger.getVelocity()) < 5) settle();
      }
      gsap.fromTo(".reel-bar i", { scaleX: 0 }, {
        scaleX: 1, ease: "none", scrollTrigger: { trigger: ".reel", start: "top top", end: () => `+=${distance()}`, scrub: true },
      });
      gsap.utils.toArray(".panel").forEach((panel) => {
        const media = panel.querySelector(".panel-media");
        const at = (start, end) => ({ trigger: panel, containerAnimation: reel, start, end, scrub: true });
        gsap.fromTo(panel.querySelector(".panel-frame"), { clipPath: "inset(16% 22% 16% 22% round 28px)" },
          { clipPath: "inset(0% 0% 0% 0% round 28px)", ease: "none", scrollTrigger: at("left 100%", "left 45%") });
        gsap.fromTo(media, { scale: 1.25 }, { scale: 1, ease: "none", scrollTrigger: at("left 100%", "left 25%") });
        gsap.fromTo(panel.querySelector("h3"), { xPercent: 45 },
          { xPercent: 0, ease: "none", scrollTrigger: at("left 90%", "left 30%") });
      });

      // Tabbing to a link further along brings its panel into view.
      const focus = (e) => {
        const panel = e.target.closest(".panel");
        if (!panel || !e.target.matches(":focus-visible")) return;
        const { start, end } = reel.scrollTrigger;
        const top = start + (Math.min(panel.offsetLeft - 60, distance()) / distance()) * (end - start);
        track.parentElement.scrollLeft = 0;
        ScrollSmoother.get()?.scrollTo(top, false);
      };
      track.addEventListener("focusin", focus);
      return () => {
        gsap.ticker.remove(settleWhenIdle);
        track.removeEventListener("focusin", focus);
      };
    });

    // Phones: the same frames open as they scroll up.
    mm.add(`${MOTION} and (max-width: 899px)`, () => {
      gsap.utils.toArray(".panel-frame").forEach((frame) =>
        gsap.fromTo(frame, { clipPath: "inset(12% 14% 12% 14% round 18px)" }, {
          clipPath: "inset(0% 0% 0% 0% round 18px)", ease: "none",
          scrollTrigger: { trigger: frame, start: "top bottom", end: "top 45%", scrub: true },
        })
      );
    });
  }, { scope: root });

  return (
    <section ref={root} id="projects" className="projects" data-opaque>
      <div className="reel">
        <div className="track">
          <div className="reel-intro">
            <Heading>Projects</Heading>
            <p>Each clip is the real program running.</p>
          </div>
          {filmed.map((project) => <Panel key={project.name} project={project} />)}
        </div>
        <div className="reel-bar" aria-hidden="true"><i /></div>
      </div>
      <OtherProjects />
      <Conveyor />
    </section>
  );
}
