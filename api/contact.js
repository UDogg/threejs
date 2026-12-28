import { readFileSync } from "node:fs";
import { handle, HttpError } from "../server/portal.js";

// Messages go to the address on the site unless CONTACT_TO says otherwise.
const { contact } = JSON.parse(readFileSync(new URL("../src/content/portfolio.json", import.meta.url), "utf8"));
const ready = () => Boolean(process.env.RESEND_API_KEY);

const LIMITS = { name: 100, email: 200, message: 5000 };
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 5;
const recent = new Map(); // Per server instance: slows a flood, does not stop a determined one.

function throttle(ip) {
  const now = Date.now();
  for (const [id, entry] of recent) if (entry.until < now) recent.delete(id);
  const entry = recent.get(ip) ?? { count: 0, until: now + WINDOW_MS };
  if (entry.count >= MAX_PER_WINDOW) throw new HttpError(429, "That is a lot of messages. Please try again in ten minutes.");
  entry.count += 1;
  recent.set(ip, entry);
}

export default handle({
  // Tells the page whether to send here or open the visitor's mail app.
  GET: async () => ({ ready: ready() }),

  async POST(req, res, body) {
    if (body.website) return; // Hidden from people, so only bots fill it in.
    const fields = {};
    for (const [key, max] of Object.entries(LIMITS)) {
      const value = typeof body[key] === "string" ? body[key].trim() : "";
      if (!value) throw new HttpError(400, `Please fill in your ${key}.`);
      if (value.length > max) throw new HttpError(400, `Your ${key} is too long (${max} characters at most).`);
      fields[key] = value;
    }
    if (!/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(fields.email)) throw new HttpError(400, "That email address does not look right.");
    if (!ready()) throw new HttpError(503, "The form is not connected to email yet.");
    throttle(String(req.headers["x-real-ip"] || req.socket?.remoteAddress || "unknown"));

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.CONTACT_FROM || "Portfolio <onboarding@resend.dev>",
        to: [process.env.CONTACT_TO || contact.email],
        reply_to: fields.email,
        subject: `Portfolio message from ${fields.name.replace(/\s+/g, " ")}`,
        text: `${fields.message}\n\n${fields.name}\n${fields.email}`,
      }),
      signal: AbortSignal.timeout(8000),
    }).catch((error) => {
      console.error("Resend", error);
      return null;
    });
    if (!response?.ok) {
      if (response) console.error("Resend", response.status, await response.text());
      throw new HttpError(502, "The message could not be sent.");
    }
  },
});
