import React, { useEffect, useRef, useState } from "react";

import { hero, navLinks } from "../constants";
import { gsap, MOTION, reducedMotion, ScrollTrigger, useGSAP } from "../lib/gsap";
import { lockScroll, scrollToSection } from "../lib/scroll";
import { DOCUMENTS } from "./PdfViewer";

export default function Nav({ ready, onOpenDocument }) {
  const root = useRef();
  const menu = useRef();
  const toggle = useRef();
  const timeline = useRef();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");

  // Underlines the section being read.
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((e) => setCurrent((now) => (e.isIntersecting ? e.target.id : now === e.target.id ? "" : now))),
      { rootMargin: "-45% 0px -45% 0px" }
    );
    navLinks.forEach(({ id }) => {
      const section = document.getElementById(id);
      if (section) observer.observe(section);
    });
    return () => observer.disconnect();
  }, [ready]);

  useGSAP(() => {
    ScrollTrigger.create({ start: 40, end: Number.MAX_SAFE_INTEGER, toggleClass: { targets: ".nav-bar", className: "is-scrolled" } });
    gsap.matchMedia().add(MOTION, () => {
      const progress = gsap.quickSetter(".nav-progress", "scaleX");
      // Out of the way when reading down, back when scrolling up.
      const hide = gsap.to(".nav-bar", { yPercent: -110, duration: 0.45, ease: "power2.inOut", paused: true });
      let last = 0;
      const onScroll = () => {
        progress(scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight));
        if (Math.abs(scrollY - last) < 4) return;
        if (scrollY > last && scrollY > 120) hide.play();
        else hide.reverse();
        last = scrollY;
      };
      window.addEventListener("scroll", onScroll, { passive: true });
      root.current.addEventListener("focusin", () => hide.reverse());
      return () => window.removeEventListener("scroll", onScroll);
    });
    timeline.current = gsap.timeline({ paused: true })
      .set(menu.current, { visibility: "visible" })
      .fromTo(menu.current, { clipPath: "circle(0% at calc(100% - 44px) 36px)" }, { clipPath: "circle(150% at calc(100% - 44px) 36px)", duration: 0.8, ease: "machine" })
      .from(".menu a", { yPercent: 120, stagger: 0.05, duration: 0.6 }, 0.25);
  }, { scope: root });

  useEffect(() => {
    if (!timeline.current) return;
    lockScroll(open);
    if (reducedMotion()) timeline.current.progress(open ? 1 : 0).pause();
    else timeline.current.timeScale(open ? 1 : 1.6)[open ? "play" : "reverse"]();
    if (!open) return;
    const escape = (e) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      toggle.current.focus();
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [open]);

  const follow = (id) => (e) => {
    e.preventDefault();
    setOpen(false);
    lockScroll(false);
    if (DOCUMENTS[id]) onOpenDocument(DOCUMENTS[id]);
    else scrollToSection(id);
  };
  const links = (roll) =>
    navLinks.map((link) => (
      <li key={link.id}>
        <a href={DOCUMENTS[link.id]?.url ?? `#${link.id}`} onClick={follow(link.id)} aria-current={current === link.id ? "true" : undefined}>
          {roll ? <span className="roll" data-text={link.title}>{link.title}</span> : link.title}
        </a>
      </li>
    ));

  return (
    <div ref={root}>
      <a href="#about" className="skip" onClick={follow("about")}>Skip to content</a>
      <header className="nav-bar">
        <a href="#top" className="nav-name" onClick={follow("top")}>{hero.name}</a>
        <nav aria-label="Main"><ul>{links(true)}</ul></nav>
        <button ref={toggle} className="nav-toggle" aria-expanded={open} aria-controls="menu" onClick={() => setOpen(!open)}>
          {open ? "Close" : "Menu"}
        </button>
        <i className="nav-progress" aria-hidden="true" />
      </header>
      <nav ref={menu} id="menu" className="menu" aria-label="Menu" inert={open ? undefined : ""}>
        <ul>{links(false)}</ul>
      </nav>
    </div>
  );
}
