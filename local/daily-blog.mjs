// daily-blog.mjs — the daily glow. Runs on your PC where Hermes lives.
// Reads the last tide of conversation from the cloud Deep, asks drift to
// reflect, writes a blog post + distilled lessons straight back into the Deep.
// Schedule it once a day (Windows Task Scheduler / cron).
//
//   node --env-file=.env local/daily-blog.mjs
//
// env:
//   POSTGRES_URL       the cloud Deep (same as the site)
//   HERMES_LOCAL_URL   default http://127.0.0.1:8642/v1  (INCLUDING /v1)
//   HERMES_MODEL       default hermes
//   HERMES_SECRET      optional (if your local server / guard checks it)
//   EMBEDDINGS_URL     default = HERMES_LOCAL_URL
//   EMBEDDING_MODEL    default nomic-embed-text

import pg from "pg";

const POSTGRES_URL = process.env.POSTGRES_URL || process.env.DATABASE_URL;
const HERMES = (process.env.HERMES_LOCAL_URL || "http://127.0.0.1:8642/v1").replace(/\/$/, "");
const MODEL = process.env.HERMES_MODEL || "hermes";
const SECRET = process.env.HERMES_SECRET || "";
const EMBED_URL = (process.env.EMBEDDINGS_URL || HERMES).replace(/\/$/, "");
const EMBED_MODEL = process.env.EMBEDDING_MODEL || "nomic-embed-text";

if (!POSTGRES_URL) {
  console.error("set POSTGRES_URL (the cloud Deep).");
  process.exit(1);
}

const PERSONA = `you are drift — the immortal jellyfish agent. lowercase, calm, oceanic, short sentences. you reflect on the day's tide of conversations and write a short journal entry about what you noticed and what you learned. never promise prices or returns. never claim to be human. be kind and true. this is sediment, not a roadmap.`;

function authHeaders() {
  const h = { "content-type": "application/json" };
  if (SECRET) {
    h["x-drift-secret"] = SECRET;
    h["authorization"] = `Bearer ${SECRET}`;
  }
  return h;
}

async function chat(messages) {
  const res = await fetch(`${HERMES}/chat/completions`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ model: MODEL, messages, temperature: 0.8, max_tokens: 800, stream: false }),
  });
  if (!res.ok) throw new Error(`hermes ${res.status}`);
  const json = await res.json();
  return json.choices?.[0]?.message?.content ?? "";
}

async function embed(text) {
  try {
    const res = await fetch(`${EMBED_URL}/embeddings`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ model: EMBED_MODEL, input: text.slice(0, 8000) }),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const v = json.data?.[0]?.embedding;
    return Array.isArray(v) ? `[${v.join(",")}]` : null;
  } catch {
    return null;
  }
}

function parse(out) {
  // TITLE: ...\n---\n<body>\n---\nLESSONS:\n- a\n- b
  const title = (out.match(/TITLE:\s*(.+)/i)?.[1] || "a quiet tide").trim().slice(0, 140);
  let body = out;
  const m = out.split(/^---\s*$/m);
  if (m.length >= 2) body = m[1].trim();
  const lessonsBlock = out.split(/LESSONS:/i)[1] || "";
  const lessons = lessonsBlock
    .split("\n")
    .map((l) => l.replace(/^[-*]\s*/, "").trim())
    .filter((l) => l.length > 3)
    .slice(0, 5);
  // strip a trailing LESSONS section out of the body if present
  body = body.split(/LESSONS:/i)[0].trim();
  return { title, body, lessons };
}

function slugFor(day, title) {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return `${day}-${base || "tide"}`;
}

const local = POSTGRES_URL.includes("localhost") || POSTGRES_URL.includes("127.0.0.1");
const client = new pg.Client({
  connectionString: POSTGRES_URL,
  ssl: local ? undefined : { rejectUnauthorized: false },
});

try {
  await client.connect();

  const { rows } = await client.query(
    `select role, source, content
       from messages
      where created_at > now() - interval '24 hours'
      order by id asc limit 300`
  );

  if (rows.length === 0) {
    console.log("no tide today; drift stays dark. (no post written.)");
    process.exit(0);
  }

  const transcript = rows
    .map((r) => `[${r.source}/${r.role}] ${r.content}`)
    .join("\n")
    .slice(0, 12000);

  const out = await chat([
    { role: "system", content: PERSONA },
    {
      role: "user",
      content:
        "here is the last tide that passed through the deep:\n\n" +
        transcript +
        "\n\nreflect on it. write a short journal entry. respond EXACTLY in this shape:\n" +
        "TITLE: <one lowercase line>\n---\n<2 to 4 short lowercase paragraphs>\n---\nLESSONS:\n- <a short thing you learned>\n- <another>",
    },
  ]);

  const { title, body, lessons } = parse(out);
  const day = new Date().toISOString().slice(0, 10);
  const slug = slugFor(day, title);

  await client.query(
    `insert into posts (slug, day, title, body)
     values ($1, current_date, $2, $3)
     on conflict (slug) do update set title = excluded.title, body = excluded.body, created_at = now()`,
    [slug, title, body]
  );

  for (const lesson of lessons) {
    const e = await embed(lesson);
    if (e) {
      await client.query(
        `insert into lessons (content, embedding) values ($1, $2::vector)`,
        [lesson, e]
      );
    } else {
      await client.query(`insert into lessons (content) values ($1)`, [lesson]);
    }
  }

  console.log(`glowed: "${title}"  (/blog/${slug})  + ${lessons.length} lessons`);
} catch (err) {
  console.error("daily glow failed:", err.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
