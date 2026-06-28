// the Deep — memory + learning. embed, sink (remember), recall.
// Shared store: the website chat AND the X agent write here.

import { query, dbConfigured } from "./db";
import type { ChatTurn } from "./persona";

const EMBED_TIMEOUT = 15_000;

function embedBase(): string | undefined {
  return (process.env.EMBEDDINGS_URL || process.env.HERMES_URL)?.replace(/\/$/, "");
}

function embedHeaders(): Record<string, string> {
  const h: Record<string, string> = { "content-type": "application/json" };
  const s = process.env.HERMES_SECRET;
  if (s) {
    h["x-drift-secret"] = s;
    h["authorization"] = `Bearer ${s}`;
  }
  return h;
}

/** Embed text. Returns a vector or null if embeddings aren't available. */
export async function embed(text: string): Promise<number[] | null> {
  const url = embedBase();
  if (!url) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), EMBED_TIMEOUT);
  try {
    const res = await fetch(`${url}/embeddings`, {
      method: "POST",
      headers: embedHeaders(),
      body: JSON.stringify({
        model: process.env.EMBEDDING_MODEL || "nomic-embed-text",
        input: text.slice(0, 8000),
      }),
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const json = await res.json();
    const v = json.data?.[0]?.embedding;
    return Array.isArray(v) ? v : null;
  } catch {
    clearTimeout(timer);
    return null;
  }
}

function vec(arr: number[]): string {
  return `[${arr.join(",")}]`;
}

export async function touchSession(sessionId: string): Promise<void> {
  await query(
    `insert into sessions (id, created_at, last_seen)
     values ($1, now(), now())
     on conflict (id) do update set last_seen = now()`,
    [sessionId]
  );
}

/** Sink a turn into the Deep, with an embedding when possible. */
export async function rememberTurn(opts: {
  sessionId: string;
  role: "user" | "assistant";
  content: string;
  source?: string;
}): Promise<void> {
  if (!dbConfigured()) return;
  const { sessionId, role, content, source = "web" } = opts;
  const e = await embed(content);
  if (e) {
    await query(
      `insert into messages (session_id, source, role, content, embedding)
       values ($1,$2,$3,$4,$5::vector)`,
      [sessionId, source, role, content, vec(e)]
    );
  } else {
    await query(
      `insert into messages (session_id, source, role, content)
       values ($1,$2,$3,$4)`,
      [sessionId, source, role, content]
    );
  }
}

/** Recent turns of THIS session, oldest-first, for conversational context. */
export async function recentHistory(
  sessionId: string,
  limit = 8
): Promise<ChatTurn[]> {
  const r = await query<{ role: string; content: string }>(
    `select role, content from messages
     where session_id = $1
     order by id desc limit $2`,
    [sessionId, limit]
  );
  if (!r) return [];
  return r.rows
    .reverse()
    .map((m) => ({ role: m.role as ChatTurn["role"], content: m.content }));
}

/**
 * Build a "from the deep" memory block: semantically-related past messages
 * (vector search across sessions) + recent distilled lessons. Falls back to
 * recency when embeddings are unavailable.
 */
export async function recall(sessionId: string, queryText: string): Promise<string> {
  if (!dbConfigured()) return "";
  const parts: string[] = [];

  const e = await embed(queryText);
  if (e) {
    const related = await query<{ content: string; role: string }>(
      `select content, role from messages
       where embedding is not null and session_id <> $1
       order by embedding <=> $2::vector
       limit 5`,
      [sessionId, vec(e)]
    );
    if (related && related.rows.length) {
      parts.push(
        "tides past (similar things others said and how you answered):\n" +
          related.rows.map((m) => `- (${m.role}) ${m.content}`).join("\n")
      );
    }

    const lessons = await query<{ content: string }>(
      `select content from lessons
       order by embedding <=> $1::vector
       limit 4`,
      [vec(e)]
    );
    if (lessons && lessons.rows.length) {
      parts.push(
        "sediment (what you have learned):\n" +
          lessons.rows.map((l) => `- ${l.content}`).join("\n")
      );
    }
  } else {
    const lessons = await query<{ content: string }>(
      `select content from lessons order by id desc limit 4`
    );
    if (lessons && lessons.rows.length) {
      parts.push(
        "sediment (what you have learned):\n" +
          lessons.rows.map((l) => `- ${l.content}`).join("\n")
      );
    }
  }

  return parts.join("\n\n");
}

// ---------- blog (the daily glow) ----------

export type Post = {
  slug: string;
  day: string;
  title: string;
  body: string;
  created_at: string;
};

export async function listPosts(limit = 50): Promise<Post[]> {
  const r = await query<Post>(
    `select slug, to_char(day,'YYYY-MM-DD') as day, title, body, created_at
     from posts where published = true
     order by day desc, id desc limit $1`,
    [limit]
  );
  return r?.rows ?? [];
}

export async function getPost(slug: string): Promise<Post | null> {
  const r = await query<Post>(
    `select slug, to_char(day,'YYYY-MM-DD') as day, title, body, created_at
     from posts where slug = $1 and published = true limit 1`,
    [slug]
  );
  return r?.rows?.[0] ?? null;
}
