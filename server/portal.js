// Shared code for the portal's serverless functions (api/*.js).
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

const REPO = process.env.PORTAL_REPO || "UDogg/threejs";
const BRANCH = process.env.PORTAL_BRANCH || "main";
const COOKIE = "__Host-portal";
const SESSION_SECONDS = 8 * 60 * 60;
const MIN_PASSWORD = 12;

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const sha256 = (value) => createHash("sha256").update(value).digest();

const config = () => {
  const password = process.env.PORTAL_PASSWORD || "";
  const token = process.env.PORTAL_GITHUB_TOKEN || "";
  if (password.length < MIN_PASSWORD || !token) {
    throw new HttpError(
      503,
      `The portal is not set up here: PORTAL_PASSWORD (${MIN_PASSWORD}+ characters) and PORTAL_GITHUB_TOKEN are needed. See the README.`
    );
  }
  // Changing either secret signs every session out.
  return { password, token, key: sha256(`${password}\0${token}`) };
};

const sign = (expires, key) => createHmac("sha256", key).update(String(expires)).digest("hex");
const safeEqual = (a, b) => timingSafeEqual(sha256(a), sha256(b));

const cookie = (value, maxAge) =>
  `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;

// Slows guessing down. It is per server instance, so the password's length is
// the real protection.
const failures = new Map();
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 8;

export async function login(req, res, password) {
  const { password: expected, key } = config();
  const ip = String(req.headers["x-real-ip"] || req.socket?.remoteAddress || "unknown");
  const now = Date.now();
  for (const [id, entry] of failures) if (entry.until < now) failures.delete(id);
  const entry = failures.get(ip) ?? { count: 0, until: now + WINDOW_MS };
  if (entry.count >= MAX_FAILURES) {
    throw new HttpError(429, "Too many attempts. Try again in 15 minutes.");
  }
  if (typeof password !== "string" || !safeEqual(password, expected)) {
    entry.count += 1;
    failures.set(ip, entry);
    await new Promise((resolve) => setTimeout(resolve, 600));
    throw new HttpError(401, "Wrong password.");
  }
  failures.delete(ip);
  const expires = Math.floor(now / 1000) + SESSION_SECONDS;
  res.setHeader("Set-Cookie", cookie(`${expires}.${sign(expires, key)}`, SESSION_SECONDS));
}

export function logout(res) {
  res.setHeader("Set-Cookie", cookie("", 0));
}

export function requireSession(req) {
  const { key } = config();
  const match = String(req.headers.cookie || "").match(new RegExp(`(?:^|;\\s*)${COOKIE}=(\\d+)\\.([0-9a-f]{64})`));
  if (!match || Number(match[1]) < Date.now() / 1000 || !safeEqual(match[2], sign(match[1], key))) {
    throw new HttpError(401, "Please sign in.");
  }
}

// Wraps a function: picks the method, requires JSON on writes (which, with the
// SameSite cookie, keeps other sites from posting here) and reports errors.
export const handle = (methods) => async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  try {
    const run = methods[req.method];
    if (!run) throw new HttpError(405, "Method not allowed.");
    let body = {};
    if (req.method !== "GET") {
      if (!String(req.headers["content-type"] || "").startsWith("application/json")) {
        throw new HttpError(415, "Expected JSON.");
      }
      try {
        body = req.body || {};
      } catch {
        throw new HttpError(400, "Invalid JSON.");
      }
    }
    res.status(200).json((await run(req, res, body)) ?? { ok: true });
  } catch (error) {
    if (!(error instanceof HttpError)) console.error(error);
    const known = error instanceof HttpError;
    res.status(known ? error.status : 500).json({ error: known ? error.message : "Something went wrong." });
  }
};

async function github(path, options = {}) {
  const { token } = config();
  const response = await fetch(`https://api.github.com/repos/${REPO}/contents/${path}`, {
    ...options,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "User-Agent": "portfolio-portal",
      "X-GitHub-Api-Version": "2022-11-28",
    },
  });
  if (response.ok) return response.json();
  if (response.status === 404 && !options.method) return null;
  if (response.status === 409 || response.status === 422) {
    throw new HttpError(409, "The site was changed somewhere else since you opened this. Reload to get the latest version.");
  }
  console.error("GitHub", response.status, await response.text());
  throw new HttpError(
    502,
    [401, 403, 404].includes(response.status)
      ? "GitHub refused the request. PORTAL_GITHUB_TOKEN may have expired or lack Contents write access."
      : "GitHub did not answer properly. Try again shortly."
  );
}

export const readFile = (path) => github(`${path}?ref=${encodeURIComponent(BRANCH)}`);

export async function writeFile(path, base64, message, sha) {
  const result = await github(path, {
    method: "PUT",
    body: JSON.stringify({ message, content: base64, branch: BRANCH, ...(sha && { sha }) }),
  });
  return { sha: result.content.sha, commitUrl: result.commit.html_url };
}
