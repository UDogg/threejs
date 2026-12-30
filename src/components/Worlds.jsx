import React, { useRef } from "react";

import { gsap, MOTION, useGSAP } from "../lib/gsap";
import Clip from "./Clip";
import Heading from "./Heading";

const WORLDS = [
  { href: "/opening/", name: "Opening titles", action: "Watch the opening", text: "A clockwork map of my work. Eight cities build themselves out of gears, stone and brass, modelled in CAD and Blender.", video: "/media/opening.mp4", image: "/media/opening.jpg" },
  { href: "/three-body/", name: "The three-body problem", action: "Throw some suns", text: "My favourite unsolved problem. Three suns, one law and no formula, with a map of how it ends that you can zoom into.", video: "/media/three-body.mp4", image: "/media/three-body.jpg" },
];

/* Doors to the two pages that are whole scenes of their own. */
export default function Worlds() {
  const root = useRef();
  useGSAP(() => {
    gsap.matchMedia().add(MOTION, () => {
      gsap.utils.toArray(".world").forEach((world) =>
        gsap.from(world, { y: 90, autoAlpha: 0, scrollTrigger: { trigger: world, start: "top 90%" } })
      );
    });
  }, { scope: root });

  return (
    <section id="worlds" ref={root} className="worlds" data-opaque>
      <Heading>Step inside</Heading>
      <div className="worlds-list">
        {WORLDS.map(({ href, name, action, text, ...clip }) => (
          <article key={href} className="world">
            <div className="world-media"><Clip {...clip} title={name} /></div>
            <h3>{name}</h3>
            <p>{text}</p>
            <a className="button" href={href}>{action}</a>
          </article>
        ))}
      </div>
    </section>
  );
}
