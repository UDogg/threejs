import React, { useRef, useSyncExternalStore } from "react";

import { gsap, ScrollTrigger, useGSAP } from "../lib/gsap";
import { cluster } from "../lib/raft";

const ROLES = { leader: "leads", candidate: "asks for votes", follower: "follows" };

// Lets visitors break the ring of servers next to it, by clicking a server in
// the 3D scene or its button. `children` share the space that takes clicks.
export default function Cluster({ children }) {
  const zone = useRef();
  const { nodes, term, status } = useSyncExternalStore(cluster.subscribe, cluster.getSnapshot);

  useGSAP(() => {
    const tick = (_, delta) => cluster.tick(Math.min(delta, 100));
    ScrollTrigger.create({
      trigger: zone.current.parentElement, start: "top 60%", end: "bottom 40%",
      onToggle: ({ isActive }) => (isActive ? gsap.ticker.add(tick) : gsap.ticker.remove(tick)),
    });
    return () => gsap.ticker.remove(tick);
  });

  const hit = (e) =>
    e.target.closest("button") ? -1 : cluster.screen.findIndex((p) => p && Math.hypot(e.clientX - p.x, e.clientY - p.y) < p.r);
  const point = (e) => {
    const i = hit(e);
    if (i < 0) delete zone.current.dataset.cursor;
    else zone.current.dataset.cursor = nodes[i].alive ? "Break" : "Fix";
  };
  const click = (e) => {
    const i = hit(e);
    if (i >= 0) cluster.toggle(i);
  };

  return (
    <div ref={zone} className="work-title" onPointerMove={point} onClick={click}>
      {children}
      <div className="card cluster">
        <h3>Break my cluster</h3>
        <p className="cluster-status" role="status">{status}</p>
        <div className="cluster-nodes">
          {nodes.map((node, i) => (
            <button
              key={i} type="button" className={node.alive ? `is-${node.role}` : "is-down"} onClick={() => cluster.toggle(i)}
              aria-label={`${node.alive ? "Break" : "Fix"} n${i + 1}, which ${node.alive ? ROLES[node.role] : "is down"}`}
            >
              n{i + 1}
            </button>
          ))}
          <span className="quiet">Term {term}</span>
        </div>
        <p className="quiet">
          A simulation at quarter speed. The real DistKV replaced a crashed leader in 0.80 s without failing a request.{" "}
          <a href="/projects/distkv/">How it works</a>
        </p>
      </div>
    </div>
  );
}
