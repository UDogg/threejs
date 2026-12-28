import { handle, HttpError, readFile, requireSession, writeFile } from "../server/portal.js";
import { validateContent } from "../src/content/schema.js";

const PATH = "src/content/portfolio.json";

export default handle({
  async GET(req) {
    requireSession(req);
    const file = await readFile(PATH);
    if (!file) throw new HttpError(404, `${PATH} is not on the published branch yet.`);
    return { sha: file.sha, content: JSON.parse(Buffer.from(file.content, "base64").toString("utf8")) };
  },

  async PUT(req, res, body) {
    requireSession(req);
    // The sha makes GitHub refuse the save if the file changed in the meantime.
    if (typeof body.sha !== "string" || !body.sha) throw new HttpError(400, "Missing version.");
    const { content, errors } = validateContent(body.content);
    if (errors.length) throw new HttpError(400, errors.join("\n"));

    const lastUpdated = new Date().toISOString().slice(0, 10);
    const json = `${JSON.stringify({ lastUpdated, ...content }, null, 2)}\n`;
    return writeFile(PATH, Buffer.from(json).toString("base64"), "Update site content from the portal", body.sha);
  },
});
