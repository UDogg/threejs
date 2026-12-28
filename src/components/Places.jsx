import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";

import { places as content } from "../constants";
import { gsap, reducedMotion, useGSAP } from "../lib/gsap";
import ErrorBoundary from "./ErrorBoundary";
import Heading from "./Heading";

const Globe = lazy(() => import("./Globe"));

const RAD = Math.PI / 180;
const parse = (text) => text.split(",").map(Number);
const distance = ([a, b], [c, d]) =>
  6371 * Math.acos(Math.min(1, Math.sin(a * RAD) * Math.sin(c * RAD) + Math.cos(a * RAD) * Math.cos(c * RAD) * Math.cos((b - d) * RAD)));

// A globe with the places in my story. It stands alone: its own scene, its own
// state, and nothing outside this section reads or moves it.
export default function Places() {
  const root = useRef();
  const stage = useRef();
  const places = useMemo(() => content.map((p) => ({ ...p, at: parse(p.coordinates) })), []);
  const [active, setActive] = useState(0);
  const [near, setNear] = useState(false); // loads the globe just before it is seen
  const [seen, setSeen] = useState(false);
  const turn = useRef(null);
  turn.current ??= { yaw: -places[0].at[1] * RAD + 1.4, pitch: 0.2 };

  useEffect(() => {
    const load = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: "100% 0px" });
    const run = new IntersectionObserver(([e]) => setSeen(e.isIntersecting));
    load.observe(root.current);
    run.observe(stage.current);
    return () => (load.disconnect(), run.disconnect());
  }, []);

  // Turns the short way round to the chosen place.
  useGSAP(() => {
    if (!seen) return;
    const [lat, lng] = places[active].at;
    const full = Math.PI * 2;
    const yaw = -lng * RAD;
    gsap.to(turn.current, {
      yaw: yaw + Math.round((turn.current.yaw - yaw) / full) * full, pitch: lat * RAD * 0.8,
      duration: reducedMotion() ? 0 : 1.8, ease: "machine", overwrite: true,
    });
  }, { dependencies: [active, seen] });

  const drag = useRef(null);
  const down = (e) => {
    drag.current = { x: e.clientX, y: e.clientY };
    gsap.killTweensOf(turn.current);
  };
  const move = (e) => {
    if (!drag.current || !e.buttons) return;
    turn.current.yaw += (e.clientX - drag.current.x) * 0.006;
    turn.current.pitch = gsap.utils.clamp(-1.2, 1.2, turn.current.pitch + (e.clientY - drag.current.y) * 0.005);
    drag.current = { x: e.clientX, y: e.clientY };
  };

  const place = places[active];
  const next = places[(active + 1) % places.length];
  return (
    <section ref={root} id="places" className="places" data-opaque>
      <Heading>Places</Heading>
      <div className="places-body">
        <div ref={stage} className="globe" aria-hidden="true" data-cursor="Drag" onPointerDown={down} onPointerMove={move} onPointerUp={() => (drag.current = null)}>
          {near && (
            <ErrorBoundary>
              <Suspense fallback={null}><Globe running={seen} turn={turn.current} places={places} active={active} onPick={setActive} /></Suspense>
            </ErrorBoundary>
          )}
        </div>
        <div>
          <div className="places-tabs">
            {places.map((p, i) => <button key={p.name} type="button" aria-pressed={i === active} onClick={() => setActive(i)}>{p.name}</button>)}
          </div>
          <div className="card place" aria-live="polite">
            <h3>{place.name}</h3>
            <p>{place.text}</p>
            <ul>{place.points.map((point) => <li key={point}>{point}</li>)}</ul>
            {next !== place && <p className="quiet">{(Math.round(distance(place.at, next.at) / 100) * 100).toLocaleString("en")} km from {next.name}</p>}
          </div>
        </div>
      </div>
    </section>
  );
}
