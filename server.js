import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";

import authHandler from "./api/auth.js";
import chatHandler from "./api/chat.js";
import searchHandler from "./api/search.js";
import viewHandler from "./api/view.js";

const PORT = Number(process.env.PORT || 10000);
const ROOT_DIR = process.cwd();
const INDEX_PATH = path.join(ROOT_DIR, "index.html");

const API_ROUTES = {
  "/api/auth": authHandler,
  "/api/chat": chatHandler,
  "/api/search": searchHandler,
  "/api/view": viewHandler
};

function readBodyBuffer(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function firstHeaderValue(val, fallback) {
  if (!val) return fallback;
  const raw = Array.isArray(val) ? val[0] : String(val);
  const first = raw.split(",")[0].trim();
  return first || fallback;
}

async function toWebRequest(req) {
  const proto = firstHeaderValue(req.headers["x-forwarded-proto"], "http");
  const host = firstHeaderValue(req.headers["x-forwarded-host"] || req.headers.host, "localhost");
  const fullUrl = `${proto}://${host}${req.url || "/"}`;

  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (v === undefined) continue;
    if (Array.isArray(v)) {
      for (const item of v) headers.append(k, item);
    } else {
      headers.set(k, v);
    }
  }

  const method = (req.method || "GET").toUpperCase();
  const hasBody = method !== "GET" && method !== "HEAD";
  const body = hasBody ? await readBodyBuffer(req) : undefined;

  return new Request(fullUrl, {
    method,
    headers,
    body
  });
}

async function sendWebResponse(req, res, webRes) {
  const headerObj = {};
  webRes.headers.forEach((value, key) => {
    headerObj[key] = value;
  });
  res.writeHead(webRes.status || 200, headerObj);

  if (!webRes.body) {
    res.end();
    return;
  }

  const nodeStream = Readable.fromWeb(webRes.body);
  nodeStream.on("error", (err) => {
    console.error("[Stream error]", err);
    if (!res.headersSent) res.writeHead(502);
    res.end();
  });
  req.on("close", () => {
    if (!nodeStream.destroyed) nodeStream.destroy();
  });
  nodeStream.pipe(res);
}

const server = http.createServer(async (req, res) => {
  try {
    const parsedUrl = new URL(req.url || "/", "http://localhost");
    const pathname = parsedUrl.pathname;

    if (pathname === "/healthz") {
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    const handler = API_ROUTES[pathname];
    if (handler) {
      const webReq = await toWebRequest(req);
      const webRes = await handler(webReq);
      await sendWebResponse(req, res, webRes);
      return;
    }

    if (pathname === "/" || pathname === "/index.html") {
      fs.readFile(INDEX_PATH, (err, data) => {
        if (err) {
          res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
          res.end("index.html not found");
          return;
        }
        res.writeHead(200, {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-cache"
        });
        res.end(data);
      });
      return;
    }

    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not Found");
  } catch (err) {
    console.error("[Server error]", err);
    if (!res.headersSent) {
      res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
    }
    res.end(JSON.stringify({ error: "Internal Server Error" }));
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Kabirunrun server running on port ${PORT}`);
});
