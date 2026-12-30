import React, { useRef } from "react";

import { contact, lastUpdated } from "../constants";
import { gsap, MOTION, useGSAP } from "../lib/gsap";
import { JokeScore } from "./Jokes";

const updatedOn = new Date(lastUpdated).toLocaleDateString("en-US", { dateStyle: "medium", timeZone: "UTC" });
const withoutScheme = (url) => url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
const external = { target: "_blank", rel: "noopener noreferrer" };

const icons = {
  home: <path d="M3 11.5 12 4l9 7.5M5.5 9.5V20h13V9.5M10 20v-6h4v6" />,
  mail: <path d="M3 6h18v12H3zM3 7l9 6.5L21 7" />,
  phone: <path d="M6 3h3.5l1.5 5-2.2 1.6a12 12 0 0 0 5.6 5.6L16 13l5 1.5V18a3 3 0 0 1-3 3A15 15 0 0 1 3 6a3 3 0 0 1 3-3z" />,
  code: <path d="m8 7-5 5 5 5M16 7l5 5-5 5M14 4l-4 16" />,
  person: <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4.5 3.5-7 8-7s8 2.5 8 7" />,
  globe: <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18" />,
};

const rows = [
  { icon: "home", text: contact.location, href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(contact.location ?? "")}`, ...external },
  { icon: "mail", text: contact.email, href: `mailto:${contact.email}` },
  { icon: "phone", text: contact.phone, href: `tel:${(contact.phone ?? "").replace(/[^+\d]/g, "")}` },
  { icon: "code", text: contact.github && withoutScheme(contact.github), href: contact.github, ...external },
  { icon: "person", text: contact.linkedin && withoutScheme(contact.linkedin), href: contact.linkedin, ...external },
  { icon: "globe", text: contact.website && withoutScheme(contact.website), href: contact.website, ...external },
].filter((row) => row.text);

export default function Footer() {
  const root = useRef();
  useGSAP(() => {
    gsap.matchMedia().add(MOTION, () => {
      gsap.from(".footer-rows li", {
        y: 60, autoAlpha: 0, stagger: 0.07, scrollTrigger: { trigger: ".footer-rows", start: "top 90%" },
      });
    });
  }, { scope: root });

  return (
    <footer ref={root} className="footer" data-opaque>
      <p className="footer-intro">
        Welcome to my portfolio website! My name is <a href={contact.linkedin} {...external}>{contact.fullName}</a>.
        I studied Computer Science at <a href="https://www.psu.edu/" {...external}>The Pennsylvania State University</a>.
        My contacts are listed below.
      </p>
      <ul className="footer-rows">
        {rows.map(({ icon, text, ...link }) => (
          <li key={icon}>
            <a {...link}>
              <svg viewBox="0 0 24 24" aria-hidden="true">{icons[icon]}</svg>
              <span>{text}</span>
            </a>
          </li>
        ))}
      </ul>
      <JokeScore />
      <div className="footer-small">
        <p>Last updated: {updatedOn}. <a href="/admin/">Edit site</a></p>
        <p>
          3D models: <a href="https://sketchfab.com/3d-models/gaming-desktop-pc-d1d8282c9916438091f11aeb28787b66" {...external}>Gaming Desktop PC</a> by Yolala1232
          and <a href="https://sketchfab.com/3d-models/stylized-planet-789725db86f547fc9163b00f302c3e70" {...external}>Stylized planet</a> by cmzw,
          both <a href="https://creativecommons.org/licenses/by/4.0/" {...external}>CC BY 4.0</a>, compressed.
          Ship, meteors, rover, dish and astronauts from the <a href="https://kenney.nl/assets/space-kit" {...external}>Space Kit</a> by Kenney, CC0.
          The clockwork cities were modelled for this site; their map uses <a href="https://www.naturalearthdata.com/" {...external}>Natural Earth</a>.
          First version based on a course by <a href="https://www.youtube.com/@javascriptmastery" {...external}>JavaScript Mastery</a>.
        </p>
      </div>
    </footer>
  );
}
