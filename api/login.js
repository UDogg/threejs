import { handle, login, logout } from "../server/portal.js";

export default handle({
  POST: (req, res, body) => login(req, res, body.password),
  DELETE: (req, res) => logout(res),
});
