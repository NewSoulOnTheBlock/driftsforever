// guard.mjs — a tiny reverse proxy that enforces the shared secret before
// forwarding to your local Hermes. Cloudflare Tunnel points at THIS, so a
// random who finds the tunnel URL can't burn your GPU.
//
//   HERMES_SECRET        required to enforce auth (same value as Vercel env)
//   HERMES_LOCAL_ORIGIN  default http://127.0.0.1:8642   (NOTE: origin, no /v1)
//   GUARD_PORT           default 8650
//
//   node local/guard.mjs

import http from "node:http";

const SECRET = process.env.HERMES_SECRET || "";
const TARGET = (process.env.HERMES_LOCAL_ORIGIN || "http://127.0.0.1:8642").replace(/\/$/, "");
const PORT = Number(process.env.GUARD_PORT || 8650);

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks)));
  });
}

const server = http.createServer(async (req, res) => {
  if (SECRET) {
    const got =
      req.headers["x-drift-secret"] ||
      (req.headers["authorization"] || "").replace(/^Bearer\s+/i, "");
    if (got !== SECRET) {
      res.writeHead(401, { "content-type": "text/plain" });
      res.end("unauthorized");
      return;
    }
  }

  const hasBody = !["GET", "HEAD"].includes(req.method || "GET");
  const body = hasBody ? await readBody(req) : undefined;

  let upstream;
  try {
    upstream = await fetch(TARGET + req.url, {
      method: req.method,
      headers: {
        "content-type": req.headers["content-type"] || "application/json",
        accept: req.headers["accept"] || "*/*",
      },
      body,
    });
  } catch (err) {
    res.writeHead(502, { "content-type": "text/plain" });
    res.end("hermes unreachable: " + err.message);
    return;
  }

  res.writeHead(upstream.status, {
    "content-type": upstream.headers.get("content-type") || "application/json",
    "cache-control": "no-store",
  });
  if (upstream.body) {
    for await (const chunk of upstream.body) res.write(chunk);
  }
  res.end();
});

server.listen(PORT, () => {
  console.log(`drift guard listening on :${PORT} -> ${TARGET}`);
  console.log(SECRET ? "secret enforcement: ON" : "secret enforcement: OFF (set HERMES_SECRET)");
});
