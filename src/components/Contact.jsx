import React, { useRef, useState } from "react";

import { contact } from "../constants";
import { eggs } from "../lib/eggs";
import { gsap, MOTION, ScrollTrigger, SplitText, useGSAP } from "../lib/gsap";
import ContactForm from "./ContactForm";
import Grab from "./Grab";
import Heading from "./Heading";
import Magnetic from "./Magnetic";

export default function Contact() {
  const root = useRef();
  const [copied, setCopied] = useState(false);
  const copy = () =>
    navigator.clipboard?.writeText(contact.email).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }, () => {});
  useGSAP(() => {
    // By then the astronauts beside the planet have had their say.
    ScrollTrigger.create({ trigger: root.current, start: "top 10%", once: true, onEnter: () => document.querySelector(".machine canvas") && gsap.delayedCall(4, () => eggs.find("orbit")) });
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
      <Heading className="contact-title">You came all this way.</Heading>
      <p className="contact-sub">Get in touch</p>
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
    </section>
  );
}
