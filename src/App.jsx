import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";

import About from "./components/About";
import Computer from "./components/Computer";
import Contact from "./components/Contact";
import Cursor from "./components/Cursor";
import ErrorBoundary from "./components/ErrorBoundary";
import Experience from "./components/Experience";
import Footer from "./components/Footer";
import { JokeFound } from "./components/Jokes";
import Lab from "./components/Lab";
import Film from "./components/Film";
import Hero from "./components/Hero";
import Nav from "./components/Nav";
import PdfViewer from "./components/PdfViewer";
import Places from "./components/Places";
import Preloader from "./components/Preloader";
import Projects from "./components/Projects";
import Research from "./components/Research";
import Skills from "./components/Skills";
import Testimonials from "./components/Testimonials";
import Worlds from "./components/Worlds";
import { gsap, MOTION, reducedMotion, ScrollSmoother, ScrollTrigger, useGSAP } from "./lib/gsap";
import { rig } from "./lib/rig";
import { lockScroll } from "./lib/scroll";

const machineModule = import("./components/Machine"); // starts loading at once, next to the font
const Machine = lazy(() => machineModule);

// Moves the machine from part to part as the sections with data-stop arrive.
function driveMachine(narrow) {
  const stops = gsap.utils.toArray("[data-stop]");
  const pose = (el) => ({ stop: Number(el.dataset.stop), x: Number(el.dataset.x) });
  stops.slice(1).forEach((el, i) => {
    const dim = (index) => (narrow && index > 0 && index < stops.length - 1 ? (stops[index].id === "work" ? 0.85 : 0.5) : 1);
    gsap.fromTo(rig, { ...pose(stops[i]), dim: dim(i) }, {
      ...pose(el), dim: dim(i + 1), ease: "none", immediateRender: false,
      scrollTrigger: { trigger: el, start: "top bottom", end: "top 15%", scrub: true },
    });
  });
  // Coloured sections rise as a rounded card and open to full width.
  if (!reducedMotion()) {
    gsap.utils.toArray("[data-opaque]").forEach((el) =>
      gsap.fromTo(el, { clipPath: "inset(0px 9% 0px 9% round 90px 90px 0px 0px)" }, {
        clipPath: "inset(0px 0% 0px 0% round 0px 0px 0px 0px)", ease: "none",
        scrollTrigger: { trigger: el, start: "top bottom", end: "top 10%", scrub: true },
      })
    );
  }
  ScrollTrigger.create({
    start: 0, end: "max",
    onUpdate: (self) => {
      gsap.to(rig, { spin: gsap.utils.clamp(-5, 5, self.getVelocity() / 500), duration: 0.2, overwrite: "auto" });
      gsap.to(rig, { spin: 0, duration: 1.4, delay: 0.2 });
    },
  });
}

export default function App() {
  const [fonts, setFonts] = useState(false); // text is split into lines only once the typeface is in
  const [machine, setMachine] = useState(false);
  const [started, setStarted] = useState(false);
  const [doc, setDoc] = useState(null);
  const main = useRef();
  const machineReady = useCallback(() => setMachine(true), []);
  const start = useCallback(() => setStarted(true), []);

  useEffect(() => {
    const giveUp = setTimeout(() => (setFonts(true), setMachine(true)), 6000);
    document.fonts.load('900 1em "Archivo Variable"').catch(() => {}).then(() => setFonts(true));
    return () => clearTimeout(giveUp);
  }, []);

  // Where the pointer is over a card, for the light on its rim.
  useEffect(() => {
    const move = (e) => {
      const card = e.target.closest?.(".card, .quote, .rim");
      if (!card) return;
      const box = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${e.clientX - box.left}px`);
      card.style.setProperty("--my", `${e.clientY - box.top}px`);
    };
    // A word for whoever wanders off to another tab.
    const { title } = document;
    const leave = () => (document.title = document.hidden ? "The servers miss you" : title);
    window.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("visibilitychange", leave);
    return () => {
      window.removeEventListener("pointermove", move);
      document.removeEventListener("visibilitychange", leave);
    };
  }, []);

  // The smoother has to exist before the sections create their triggers, so
  // they are only rendered once this has run.
  const [smooth, setSmooth] = useState(false);
  useGSAP(() => {
    gsap.matchMedia().add(MOTION, () => {
      ScrollSmoother.create({ wrapper: "#smooth-wrapper", content: "#smooth-content", smooth: 1.1, effects: true });
    });
    setSmooth(true);
  });

  // The camera flies into the hero computer, whose screen then takes over.
  const [inside, setInside] = useState(null); // "computer" or "film"
  const flight = useRef(null);
  const { contextSafe } = useGSAP();
  const fly = contextSafe((into, then) => {
    if (reducedMotion() || !document.querySelector(".machine canvas")) return then();
    flight.current = gsap.timeline({ onComplete: then })
      .to(rig, { zoom: into ? 1 : 0, duration: into ? 1.5 : 1.1, ease: "machine" })
      .to("#smooth-content, .nav-bar", { opacity: into ? 0 : 1, duration: 0.4 }, into ? 0 : 0.6);
  });
  const enter = (what) => {
    if (flight.current?.isActive() || inside) return;
    lockScroll(true);
    fly(true, () => setInside(what));
  };
  const leave = (then) => {
    const button = inside === "film" ? ".hero-cue a" : ".hero-cue button";
    setInside(null);
    fly(false, () => {
      lockScroll(false);
      document.querySelector(button).focus({ preventScroll: true });
      then?.();
    });
  };

  const mounted = fonts && smooth;
  useGSAP(() => {
    if (!mounted) return;
    // Built again when the window crosses the phone width, e.g. on rotation.
    gsap.matchMedia().add({ narrow: "(max-width: 899px)", wide: "(min-width: 900px)" }, ({ conditions }) => driveMachine(conditions.narrow));
  }, { dependencies: [mounted] });

  return (
    <>
      <Preloader ready={mounted && machine} onDone={start} />
      <Cursor />
      <JokeFound />
      <Nav ready={mounted} onOpenDocument={setDoc} />
      <div className="machine" aria-hidden="true">
        {mounted && (
          <ErrorBoundary onError={machineReady}>
            <Suspense fallback={null}><Machine onReady={machineReady} hidden={!!inside} /></Suspense>
          </ErrorBoundary>
        )}
      </div>
      <div id="smooth-wrapper">
        <main id="smooth-content" ref={main}>
          {mounted && (
            <>
              <Hero started={started} onUseComputer={() => enter("computer")} onWatch={() => enter("film")} />
              <About onOpenDocument={setDoc} />
              <Projects />
              <Experience />
              <Skills />
              <Lab started={started} />
              <Worlds />
              <Research />
              <Places />
              <Testimonials />
              <Contact />
              <Footer />
            </>
          )}
        </main>
      </div>
      {inside === "film" && <Film onClose={() => leave()} />}
      {inside === "computer" && <Computer onClose={() => leave()} onOpenDocument={(file) => leave(() => setDoc(file))} />}
      {doc && <PdfViewer doc={doc} onClose={() => setDoc(null)} />}
    </>
  );
}
