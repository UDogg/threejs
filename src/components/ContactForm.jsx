import React, { useEffect, useRef, useState } from "react";

import { contact } from "../constants";
import { gsap, reducedMotion, useGSAP } from "../lib/gsap";
import { rig } from "../lib/rig";
import Magnetic from "./Magnetic";

const mailto = ({ name = "", email = "", message = "" }) =>
  `mailto:${contact.email}?subject=${encodeURIComponent(`Portfolio message from ${name}`)}&body=${encodeURIComponent(`${message}\n\n${name}\n${email}`)}`;

export default function ContactForm() {
  const root = useRef();
  const [ready, setReady] = useState(false); // can the server send email?
  const [status, setStatus] = useState("idle"); // idle | sending | sent | mailed | failed
  const [error, setError] = useState("");
  const [draft, setDraft] = useState({});

  useEffect(() => {
    fetch("/api/contact")
      .then((r) => r.json())
      .then((data) => setReady(data.ready === true))
      .catch(() => {}); // No server: the form opens the visitor's mail app instead.
  }, []);

  const { contextSafe } = useGSAP({ scope: root });
  const celebrate = contextSafe(() => {
    if (reducedMotion()) return;
    gsap.fromTo(rig, { spin: 9 }, { spin: 0, duration: 2.4, ease: "power2.out", overwrite: "auto" });
    for (let i = 0; i < 46; i++) {
      const bit = document.createElement("i");
      bit.className = "confetti";
      root.current.appendChild(bit);
      gsap.set(bit, { background: gsap.utils.random(["#7c4dff", "#ff6a3d", "#cbbdff", "#f4f0ff"]), width: gsap.utils.random(6, 16), height: gsap.utils.random(6, 26) });
      gsap.to(bit, {
        duration: 2.4, ease: "none", opacity: 0, rotation: gsap.utils.random(-900, 900), onComplete: () => bit.remove(),
        physics2D: { velocity: gsap.utils.random(350, 950), angle: gsap.utils.random(-120, -40), gravity: 900 },
      });
    }
  });

  const submit = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    setDraft(data);
    if (!ready) {
      window.location.href = mailto(data);
      setStatus("mailed");
      return;
    }
    setStatus("sending");
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || "The message could not be sent.");
      form.reset();
      setStatus("sent");
      celebrate();
    } catch (problem) {
      setError(problem instanceof TypeError ? "The message could not be sent. Are you online?" : problem.message);
      setStatus("failed");
    }
  };

  const mailLink = <a href={mailto(draft)}>send it from your mail app</a>;
  return (
    <form ref={root} className="contact-form" onSubmit={submit}>
      <label>Your name<input name="name" autoComplete="name" maxLength={100} required /></label>
      <label>Your email<input name="email" type="email" autoComplete="email" maxLength={200} required /></label>
      <label>Your message<textarea name="message" rows={5} maxLength={5000} required /></label>
      <input className="trap" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
      <Magnetic as="button" disabled={status === "sending"}>
        {status === "sending" ? "Sending…" : ready ? "Send message" : "Write in my mail app"}
      </Magnetic>
      <p role="status">
        {status === "sent" && "Sent. Thank you, I'll write back soon."}
        {status === "mailed" && <>Your mail app should have opened with this filled in. If it didn't, write to {contact.email}.</>}
        {status === "failed" && <>{error} What you wrote is still here. You can try again or {mailLink}.</>}
      </p>
    </form>
  );
}
