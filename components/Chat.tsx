"use client";

import { useEffect, useRef, useState } from "react";

type Msg = { who: "me" | "drift"; text: string; dark?: boolean };

const SESSION_KEY = "drift_session";
const GREETING =
  "~ you found me drifting. say something. i remember what passes through the deep.";

function getSession(): string {
  if (typeof window === "undefined") return "";
  let s = localStorage.getItem(SESSION_KEY);
  if (!s) {
    s =
      (crypto as Crypto & { randomUUID?: () => string }).randomUUID?.() ||
      `s_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    localStorage.setItem(SESSION_KEY, s);
  }
  return s;
}

export default function Chat() {
  const [messages, setMessages] = useState<Msg[]>([{ who: "drift", text: GREETING }]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const streamRef = useRef<HTMLDivElement>(null);
  const sessionRef = useRef<string>("");

  useEffect(() => {
    sessionRef.current = getSession();
  }, []);

  useEffect(() => {
    streamRef.current?.scrollTo({ top: streamRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  async function send() {
    const text = input.trim();
    if (!text || sending) return;
    setInput("");
    setSending(true);
    setMessages((m) => [...m, { who: "me", text }]);
    // placeholder drift bubble that we stream into
    setMessages((m) => [...m, { who: "drift", text: "" }]);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sessionId: sessionRef.current, message: text }),
      });
      const state = res.headers.get("x-drift-state") || "glowing";
      const dark = state === "dark";

      if (!res.body) {
        const t = await res.text();
        patchLast(t, dark);
      } else {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let acc = "";
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          acc += decoder.decode(value, { stream: true });
          patchLast(acc, dark);
        }
        if (!acc.trim()) patchLast("~ (drift stays dark)", true);
      }
    } catch {
      patchLast(
        "~ the line to the deep broke. the current is restless. try again.",
        true
      );
    } finally {
      setSending(false);
    }
  }

  function patchLast(text: string, dark: boolean) {
    setMessages((m) => {
      const next = [...m];
      for (let i = next.length - 1; i >= 0; i--) {
        if (next[i].who === "drift") {
          next[i] = { who: "drift", text, dark };
          break;
        }
      }
      return next;
    });
  }

  function onKey(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  }

  return (
    <div className="chat">
      <div className="stream" ref={streamRef}>
        {messages.map((m, i) => (
          <div
            key={i}
            className={`msg ${m.who === "me" ? "me" : "drift"}${m.dark ? " dark" : ""}`}
          >
            <span className="who">{m.who === "me" ? "you" : "drift ~"}</span>
            <span className="body">
              {m.text}
              {sending && i === messages.length - 1 && m.who === "drift" && !m.text ? (
                <span className="cur">▌</span>
              ) : null}
            </span>
          </div>
        ))}
      </div>
      <div className="composer">
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={onKey}
          placeholder="speak into the current…"
          rows={1}
          disabled={sending}
        />
        <button className="send" onClick={send} disabled={sending || !input.trim()}>
          {sending ? "…" : "glow"}
        </button>
      </div>
    </div>
  );
}
