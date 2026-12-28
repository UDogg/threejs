import React, { useRef, useState } from "react";

import { contact, lastUpdated } from "../constants";
import { gsap, MOTION, SplitText, useGSAP } from "../lib/gsap";
import ContactForm from "./ContactForm";
import Grab from "./Grab";
import Heading from "./Heading";
import Magnetic from "./Magnetic";

const updatedOn = new Date(lastUpdated).toLocaleDateString("en-US", { dateStyle: "medium", timeZone: "UTC" });

export default function Contact() {
  const root = useRef();
  const [copied, setCopied] = useState(false);
  const copy = () =>
    navigator.clipboard?.writeText(contact.email).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }, () => {});
  useGSAP(() => {
    gsap.matchMedia().add(MOTION, () => {
      const split = SplitText.create(".email", { type: "chars" });
      gsap.from(split.chars, {
        yPercent: 100, autoAlpha: 0, rotationX: -90, stagger: 0.025, ease: "back.out(1.7)",
        scrollTrigger: { trigger: ".email", start: "top 88%" },
      });
      gsap.from(".contact-links > *", {
        scale: 0, stagger: 0.07, ease: "back.out(1.8)", clearProps: "scale", scrollTrigger: { trigger: ".contact-links", start: "top 92%" },
      });
      gsap.from(".contact-form label", {
        x: -80, autoAlpha: 0, stagger: 0.1, scrollTrigger: { trigger: ".contact-form", start: "top 85%" },
      });
      return () => split.revert();
    });
  }, { scope: root });

  const external = { target: "_blank", rel: "noopener noreferrer" };
  return (
    <section ref={root} id="contact" className="contact" data-stop="4" data-x="0.5">
      <Grab part="planet" className="grab-planet" />
      <Heading>Say hello</Heading>
      <a className="email" href={`mailto:${contact.email}`}>{contact.email}</a>
      <div className="contact-links">
        <Magnetic as="button" onClick={copy}>{copied ? "Copied" : "Copy email"}</Magnetic>
        <Magnetic href={contact.github} {...external}>GitHub</Magnetic>
        <Magnetic href={contact.linkedin} {...external}>LinkedIn</Magnetic>
        {contact.website && <Magnetic href={contact.website} {...external}>Website</Magnetic>}
        {contact.phone && <Magnetic href={`tel:${contact.phone.replace(/[^+\d]/g, "")}`}>{contact.phone}</Magnetic>}
      </div>
      <div className="card contact-card">
        {contact.note && <p className="contact-note">{contact.note}</p>}
        <ContactForm />
      </div>
      <footer>
        <p>{contact.location}</p>
        <p>Updated {updatedOn}. <a href="/admin/">Edit site</a></p>
        <p>
          3D models: <a href="https://sketchfab.com/3d-models/gaming-desktop-pc-d1d8282c9916438091f11aeb28787b66" {...external}>Gaming Desktop PC</a> by Yolala1232
          and <a href="https://sketchfab.com/3d-models/stylized-planet-789725db86f547fc9163b00f302c3e70" {...external}>Stylized planet</a> by cmzw,
          both <a href="https://creativecommons.org/licenses/by/4.0/" {...external}>CC BY 4.0</a>, compressed.
          First version based on a course by <a href="https://www.youtube.com/@javascriptmastery" {...external}>JavaScript Mastery</a>.
        </p>
      </footer>
    </section>
  );
}
