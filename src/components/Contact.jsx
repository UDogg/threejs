import React, { useRef, useState } from "react";
import emailjs from "@emailjs/browser";

import { contact, lastUpdated } from "../constants";
import { gsap, MOTION, SplitText, useGSAP } from "../lib/gsap";
import Heading from "./Heading";
import Magnetic from "./Magnetic";

const env = import.meta.env;
const formWorks = env.VITE_APP_EMAILJS_SERVICE_ID && env.VITE_APP_EMAILJS_TEMPLATE_ID && env.VITE_APP_EMAILJS_PUBLIC_KEY;
const updatedOn = new Date(lastUpdated).toLocaleDateString("en-US", { dateStyle: "medium", timeZone: "UTC" });

function ContactForm() {
  const [status, setStatus] = useState("idle"); // idle | sending | sent | failed
  const submit = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const { name, email, message } = Object.fromEntries(new FormData(form));
    setStatus("sending");
    try {
      await emailjs.send(
        env.VITE_APP_EMAILJS_SERVICE_ID,
        env.VITE_APP_EMAILJS_TEMPLATE_ID,
        { from_name: name, to_name: contact.fullName, from_email: email, to_email: contact.email, message },
        env.VITE_APP_EMAILJS_PUBLIC_KEY
      );
      form.reset();
      setStatus("sent");
    } catch (error) {
      console.error(error);
      setStatus("failed");
    }
  };
  return (
    <form className="contact-form" onSubmit={submit}>
      <label>Your name<input name="name" autoComplete="name" required /></label>
      <label>Your email<input name="email" type="email" autoComplete="email" required /></label>
      <label>Your message<textarea name="message" rows={4} required /></label>
      <Magnetic as="button" disabled={status === "sending"}>{status === "sending" ? "Sending…" : "Send message"}</Magnetic>
      <p role="status">
        {status === "sent" && "Thank you. I will get back to you as soon as possible."}
        {status === "failed" && `That did not send. Please email ${contact.email} instead.`}
      </p>
    </form>
  );
}

export default function Contact() {
  const root = useRef();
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
      return () => split.revert();
    });
  }, { scope: root });

  const external = { target: "_blank", rel: "noopener noreferrer" };
  return (
    <section ref={root} id="contact" className="contact" data-stop="4" data-x="0.5">
      <Heading>Say hello</Heading>
      <a className="email" href={`mailto:${contact.email}`}>{contact.email}</a>
      <div className="contact-links">
        <Magnetic href={contact.github} {...external}>GitHub</Magnetic>
        <Magnetic href={contact.linkedin} {...external}>LinkedIn</Magnetic>
        {contact.website && <Magnetic href={contact.website} {...external}>Website</Magnetic>}
        {contact.phone && <Magnetic href={`tel:${contact.phone.replace(/[^+\d]/g, "")}`}>{contact.phone}</Magnetic>}
      </div>
      {formWorks && <ContactForm />}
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
