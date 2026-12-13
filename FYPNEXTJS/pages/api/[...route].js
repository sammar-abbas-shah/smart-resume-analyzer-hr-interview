import { Readable } from "node:stream";
import { getArchivedCv } from "../../lib/archivedCv";

export const config = { api: { bodyParser: false, responseLimit: false } };
const authActions = ["auth/login", "auth/demo-login", "auth/register"];
function sessionCookie(req, token, age) {
  const secure = req.socket.encrypted || process.env.COOKIE_SECURE === "true";
  return (
    "sra_session=" +
    encodeURIComponent(token) +
    "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" +
    age +
    (secure ? "; Secure" : "")
  );
}
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const segments = req.query.route;
  if (
    Array.isArray(segments) &&
    segments.length === 2 &&
    segments[0] === "company-logo" &&
    req.method === "GET" &&
    /^[\w-]+\.(png|jpg|jpeg|webp|svg)$/i.test(segments[1])
  ) {
    try {
      const logo = await fetch(
        new URL(
          "/logos/" + segments[1],
          process.env.BACKEND_URL || "http://127.0.0.1:8000",
        ),
        { redirect: "error" },
      );
      res.setHeader(
        "Content-Type",
        logo.headers.get("content-type") || "application/octet-stream",
      );
      res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.status(logo.status);
      res.end(Buffer.from(await logo.arrayBuffer()));
    } catch {
      if (!res.headersSent) res.status(502).end();
      else res.end();
    }
    return;
  }
  if (
    !Array.isArray(segments) ||
    segments.some((s) => !/^[a-zA-Z0-9_-]+$/.test(s))
  )
    return res.status(404).end();
  if (req.method !== "GET" && req.headers["x-sra-action"] !== "1")
    return res.status(403).json({ detail: "Invalid request origin." });
  const path = segments.join("/");
  if (path === "session/logout" && req.method === "POST") {
    res.setHeader("Set-Cookie", sessionCookie(req, "", 0));
    return res.json({ message: "Signed out." });
  }
  const url = new URL(
    "/api/" + path,
    process.env.BACKEND_URL || "http://127.0.0.1:8000",
  );
  url.search = new URL(req.url, "http://localhost").search;
  const headers = {};
  if (req.cookies.sra_session)
    headers.Authorization = "Bearer " + req.cookies.sra_session;
  if (req.headers["content-type"])
    headers["Content-Type"] = req.headers["content-type"];
  try {
    const opts = {
      method: req.method,
      headers,
      redirect: "error",
      cache: "no-store",
    };
    if (!["GET", "HEAD"].includes(req.method))
      Object.assign(opts, { body: Readable.toWeb(req), duplex: "half" });
    const out = await fetch(url, opts);
    if (authActions.includes(path) && out.ok) {
      const { access_token, token_type, ...data } = await out.json();
      if (!access_token || !token_type) throw Error("Invalid session response");
      res.setHeader("Set-Cookie", sessionCookie(req, access_token, 604800));
      return res.status(out.status).json(data);
    }
    const cvDownload = req.method === "GET" && /^applications\/(\d+)\/cv$/.exec(path);
    if (cvDownload && out.status === 404) {
      const error = await out.clone().json().catch(() => ({}));
      if (error.detail === "Original CV file not found on disk.") {
        const archived = await getArchivedCv(url, headers, cvDownload[1]);
        if (archived) {
          res.setHeader("Content-Type", "application/octet-stream");
          res.setHeader("Content-Disposition", "attachment; filename*=UTF-8''" + archived.filename);
          res.setHeader("X-Content-Type-Options", "nosniff");
          return res.status(200).end(archived.data);
        }
      }
    }

    res.status(out.status);
    for (const name of ["content-type", "content-disposition"])
      if (out.headers.has(name)) res.setHeader(name, out.headers.get(name));
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.end(Buffer.from(await out.arrayBuffer()));
  } catch {
    if (!res.headersSent)
      res
        .status(502)
        .json({
          detail:
            "Cannot reach the analysis service. Start the Python backend as described in guide.txt.",
        });
    else res.end();
  }
}
