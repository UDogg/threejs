import { randomBytes } from "node:crypto";
import { handle, HttpError, readFile, requireSession, writeFile } from "../server/portal.js";

const MAX_BYTES = 3 * 1024 * 1024; // Vercel caps request bodies at 4.5 MB.

// Goes by the file's own first bytes, not the name or type the browser sent.
const detect = (bytes) => {
  if (bytes.subarray(0, 5).toString("latin1") === "%PDF-") return "pdf";
  if (bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))) return "png";
  if (bytes.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex"))) return "jpg";
  if (bytes.subarray(0, 4).toString("latin1") === "RIFF" && bytes.subarray(8, 12).toString("latin1") === "WEBP") return "webp";
  if (bytes.subarray(4, 8).toString("latin1") === "ftyp") return "mp4";
  return null;
};

export default handle({
  async POST(req, res, body) {
    requireSession(req);
    const bytes = Buffer.from(typeof body.data === "string" ? body.data : "", "base64");
    if (!bytes.length) throw new HttpError(400, "The file is empty.");
    if (bytes.length > MAX_BYTES) throw new HttpError(413, "Files can be 3 MB at most.");

    const type = detect(bytes);
    if (body.kind === "resume") {
      if (type !== "pdf") throw new HttpError(400, "The resume must be a PDF.");
      const current = await readFile("public/resume.pdf");
      const { commitUrl } = await writeFile("public/resume.pdf", bytes.toString("base64"), "Update resume from the portal", current?.sha);
      return { path: "/resume.pdf", commitUrl };
    }
    if (body.kind === "video" && type !== "mp4") throw new HttpError(400, "Clips must be MP4.");
    if (body.kind !== "video" && !["png", "jpg", "webp"].includes(type)) throw new HttpError(400, "Images must be PNG, JPG or WebP.");
    const path = `/uploads/${randomBytes(6).toString("hex")}.${type}`;
    const { commitUrl } = await writeFile(`public${path}`, bytes.toString("base64"), `Upload ${body.kind === "video" ? "clip" : "image"} from the portal`);
    return { path, commitUrl };
  },
});
