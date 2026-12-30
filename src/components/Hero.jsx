import React, { useEffect, useRef, useState } from "react";

import { contact, experiences, hero, typing } from "../constants";
import { DESKTOP, gsap, MOTION, SplitText, useGSAP } from "../lib/gsap";
import { rig } from "../lib/rig";
import { tiltCards } from "../lib/tilt";
import Glyph from "./Glyph";
import Grab from "./Grab";

const COLORS = ["#ffd700", "#00bfff", "#5fe07a", "#ff6a3d", "#2dd4bf"];
const HALF = "01<>/{}[]=+*#";
// A drawing for each typed role, picked by its words.
const glyphFor = (text) =>
  [[/back/i, "server"], [/full|web|front/i, "stack"], [/system|low|kernel/i, "chip"], [/language|ai\b|speech/i, "speech"], [/graduate|state|student/i, "cap"]]
    .find(([words]) => words.test(text))?.[1] ?? "chip";
const words = contact.fullName.split(/\s+/);

// What I am doing, and what time it is where I am.
function Now() {
  const [time, setTime] = useState("");
  useEffect(() => {
    if (!/India/.test(contact.location ?? "")) return;
    const tell = () => setTime(new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date()));
    tell();
    const clock = setInterval(tell, 10000);
    return () => clearInterval(clock);
  }, []);
  const job = experiences.find(({ date }) => /present/i.test(date));
  if (!job && !time) return null;
  return <p className="hero-now">{job && <span>Now at {job.company_name.split(/\s+/)[0]}</span>}{time && <time>{time} in India</time>}</p>;
}

export default function Hero({ started, onUseComputer, onWatch }) {
  const root = useRef();
  const [role, setRole] = useState(0);
  const longest = Math.max(...words.map((w) => w.length));

  useGSAP(() => {
    if (!started) return;
    const mm = gsap.matchMedia();

    mm.add(MOTION, () => {
      const split = SplitText.create(".hero-word", { type: "chars", charsClass: "hero-char" });
      const tagline = SplitText.create(".hero-tagline", { type: "lines", mask: "lines" });

      // Arrival: letters shoot up condensed, then stretch to full width as the
      // machine rises between them.
      gsap.timeline()
        .set(root.current, { visibility: "visible" })
        .from(split.chars, { yPercent: 120, duration: 1.2, ease: "expo.out", stagger: { each: 0.035, from: "center" } })
        .from(split.chars, { "--wdth": 62, duration: 1.4, ease: "elastic.out(1, 0.6)", stagger: { each: 0.035, from: "center" } }, 0.15)
        .to(rig, { enter: 1, duration: 2, ease: "expo.out" }, 0)
        .from(tagline.lines, { yPercent: 110, stagger: 0.1 }, 0.8)
        .from(".hero-role, .hero-cue", { autoAlpha: 0, y: 20 }, 1);

      // The typing line: written out, held, deleted, next.
      tiltCards(".hero-card", 7);
      const line = root.current.querySelector(".hero-role b");
      const head = root.current.querySelector(".hero-role i");
      const typed = { n: 0 };
      const roles = gsap.timeline({ repeat: -1, delay: 1.6 });
      typing.forEach((text, i) => {
        const show = () => {
          const n = Math.round(typed.n);
          line.textContent = text.slice(0, n);
          // The next letters flicker before they settle.
          head.textContent = n && n < text.length ? Array.from({ length: Math.min(2, text.length - n) }, () => HALF[Math.floor(Math.random() * HALF.length)]).join("") : "";
          root.current.style.setProperty("--role", COLORS[i % COLORS.length]);
        };
        roles
          .call(() => setRole(i))
          .fromTo(typed, { n: 0 }, { n: text.length, duration: text.length * 0.075, ease: "none", onUpdate: show, immediateRender: false })
          .to(typed, { n: 0, duration: text.length * 0.035, ease: "none", onUpdate: show }, "+=1.5");
      });

      // Leaving: the two halves of the name pull apart.
      const leave = { trigger: root.current, start: "top top", end: "bottom top", scrub: true };
      gsap.to(".hero-line:first-child", { xPercent: -45, ease: "none", scrollTrigger: leave });
      gsap.to(".hero-line:last-of-type", { xPercent: 45, ease: "none", scrollTrigger: { ...leave } });
      gsap.to(".hero-foot", { yPercent: -120, autoAlpha: 0, ease: "none", scrollTrigger: { ...leave, end: "50% top" } });

      return () => {
        split.revert();
        tagline.revert();
      };
    });

    // Letters thin out under the pointer.
    mm.add(`${DESKTOP} and (hover: hover)`, () => {
      const chars = gsap.utils.toArray(".hero-char", root.current);
      const over = (e) => {
        const index = chars.indexOf(e.target.closest(".hero-char"));
        if (index < 0) return;
        chars.forEach((char, i) => {
          const near = Math.max(0, 1 - Math.abs(i - index) / 3);
          gsap.to(char, { "--wdth": 125 - near * 60, "--wght": 900 - near * 600, duration: 0.5, overwrite: "auto" });
        });
      };
      const out = () => gsap.to(chars, { "--wdth": 125, "--wght": 900, duration: 1.2, ease: "elastic.out(1, 0.5)", overwrite: "auto" });
      const title = root.current.querySelector("h1");
      title.addEventListener("pointerover", over);
      title.addEventListener("pointerleave", out);
      return () => {
        title.removeEventListener("pointerover", over);
        title.removeEventListener("pointerleave", out);
      };
    });

    mm.add("(prefers-reduced-motion: reduce)", () => {
      rig.enter = 1;
    });
  }, { scope: root, dependencies: [started] });

  return (
    <section ref={root} id="top" className="hero" data-stop="0" data-x="0" style={{ "--letters": longest }}>
      <Grab part="pc" className="grab-pc" label="Click or drag" onPress={onUseComputer} />
      <h1 aria-label={contact.fullName}>
        {words.map((word) => (
          <span key={word} className="hero-line" aria-hidden="true"><span className="hero-word">{word}</span></span>
        ))}
      </h1>
      <div className="hero-foot">
        <div className="card hero-card">
          <p className="hero-tagline">{hero.tagline}</p>
          <div className="hero-role" aria-hidden="true">
            <Glyph key={role} name={glyphFor(typing[role])} />
            <p><small>I am a</small><span><b>{typing[0]}</b><i /></span></p>
          </div>
          <Now />
        </div>
        <div className="hero-cue">
          <button type="button" className="button" onClick={onUseComputer}>Use the computer</button>
          <a className="button" href="/opening/" onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey) return; // still opens in a tab of its own
            e.preventDefault();
            onWatch();
          }}>Watch the opening</a>
          <span aria-hidden="true">Scroll</span>
        </div>
      </div>
    </section>
  );
}
