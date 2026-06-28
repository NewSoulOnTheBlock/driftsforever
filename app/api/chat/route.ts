import { after } from "next/server";
import { filterInbound } from "@/lib/filter";
import { streamHermes } from "@/lib/hermes";
import { buildMessages } from "@/lib/persona";
import { touchSession, recentHistory, recall, rememberTurn } from "@/lib/deep";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const DARK =
  "~ drift is in the deep right now. the bell is dark and the current is quiet. come back when the water glows again.";

function plain(text: string, state: string, status = 200): Response {
  return new Response(text, {
    status,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "x-drift-state": state,
      "cache-control": "no-store",
    },
  });
}

export async function POST(req: Request): Promise<Response> {
  let body: { sessionId?: string; message?: string };
  try {
    body = await req.json();
  } catch {
    return plain("the current brought nothing.", "filtered", 400);
  }

  const sessionId = (body.sessionId || "").toString().slice(0, 80);
  const message = (body.message || "").toString();

  if (!sessionId) return plain("no session.", "filtered", 400);

  const gate = filterInbound(message);
  if (!gate.ok) return plain(gate.reason, "filtered");

  // remember the visitor's words + gather context from the deep
  let history: Awaited<ReturnType<typeof recentHistory>> = [];
  let memoryBlock = "";
  try {
    await touchSession(sessionId);
    history = await recentHistory(sessionId);
    memoryBlock = await recall(sessionId, message);
    await rememberTurn({ sessionId, role: "user", content: message, source: "web" });
  } catch {
    /* the deep can be unreachable; drift still glows, just shallow */
  }

  const messages = buildMessages({ memoryBlock, history, userMessage: message });
  const stream = await streamHermes(messages);

  // PC or tunnel offline -> drift goes dark (lore-friendly)
  if (!stream) return plain(DARK, "dark");

  // tee the stream: glow to the visitor while accumulating to sink into the deep
  const decoder = new TextDecoder();
  let assistant = "";
  const accum = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      assistant += decoder.decode(chunk, { stream: true });
      controller.enqueue(chunk);
    },
  });

  after(async () => {
    const text = assistant.trim();
    if (text) {
      try {
        await rememberTurn({
          sessionId,
          role: "assistant",
          content: text,
          source: "web",
        });
      } catch {
        /* ignore */
      }
    }
  });

  return new Response(stream.pipeThrough(accum), {
    status: 200,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "x-drift-state": "glowing",
      "cache-control": "no-store",
    },
  });
}
