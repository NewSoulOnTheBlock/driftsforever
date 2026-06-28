// Hermes — local, OpenAI-compatible, reached via Cloudflare Tunnel in prod.
// HERMES_URL is the base INCLUDING /v1. We append /chat/completions etc.

import type { ChatTurn } from "./persona";

const TIMEOUT_MS = 45_000;

function base(): string | undefined {
  return process.env.HERMES_URL?.replace(/\/$/, "");
}

function headers(): Record<string, string> {
  const h: Record<string, string> = { "content-type": "application/json" };
  const secret = process.env.HERMES_SECRET;
  if (secret) {
    h["x-drift-secret"] = secret;
    // also send as bearer for servers that expect OpenAI-style auth
    h["authorization"] = `Bearer ${secret}`;
  }
  return h;
}

export function hermesConfigured(): boolean {
  return !!base();
}

/** Streamed chat. Returns a ReadableStream of plain-text deltas, or null if drift is dark. */
export async function streamHermes(
  messages: ChatTurn[]
): Promise<ReadableStream<Uint8Array> | null> {
  const url = base();
  if (!url) return null;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);

  let upstream: Response;
  try {
    upstream = await fetch(`${url}/chat/completions`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        model: process.env.HERMES_MODEL || "hermes",
        messages,
        stream: true,
        temperature: 0.8,
        max_tokens: 600,
      }),
      signal: ctrl.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    console.warn("[hermes] unreachable:", (err as Error).message);
    return null;
  }

  if (!upstream.ok || !upstream.body) {
    clearTimeout(timer);
    console.warn("[hermes] bad status:", upstream.status);
    return null;
  }

  // Parse OpenAI SSE -> emit plain text deltas.
  const reader = upstream.body.getReader();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buf = "";

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { done, value } = await reader.read();
        if (done) {
          clearTimeout(timer);
          controller.close();
          return;
        }
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          const t = line.trim();
          if (!t.startsWith("data:")) continue;
          const data = t.slice(5).trim();
          if (data === "[DONE]") {
            clearTimeout(timer);
            controller.close();
            return;
          }
          try {
            const json = JSON.parse(data);
            const delta = json.choices?.[0]?.delta?.content;
            if (delta) controller.enqueue(encoder.encode(delta));
          } catch {
            /* partial json across chunks — ignore */
          }
        }
      } catch (err) {
        clearTimeout(timer);
        controller.error(err);
      }
    },
    cancel() {
      clearTimeout(timer);
      reader.cancel().catch(() => {});
    },
  });
}

/** Non-streamed completion (used by tools / fallbacks). Returns text or null. */
export async function completeHermes(messages: ChatTurn[]): Promise<string | null> {
  const url = base();
  if (!url) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${url}/chat/completions`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        model: process.env.HERMES_MODEL || "hermes",
        messages,
        stream: false,
        temperature: 0.8,
        max_tokens: 600,
      }),
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const json = await res.json();
    return json.choices?.[0]?.message?.content ?? null;
  } catch {
    clearTimeout(timer);
    return null;
  }
}
