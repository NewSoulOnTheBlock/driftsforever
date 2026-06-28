import type { Metadata } from "next";
import Link from "next/link";
import Sea from "@/components/Sea";
import Chat from "@/components/Chat";

export const metadata: Metadata = {
  title: "talk — drift",
  description:
    "speak to drift. it remembers what passes through the deep, and learns from the tide.",
};

export default function Talk() {
  return (
    <>
      <Sea variant="home" />

      <div className="bar">
        <div className="row">
          <span className="logo">
            drift<span className="t">~</span>
          </span>
          <nav>
            <Link href="/">surface</Link>
            <Link href="/blog">blog</Link>
            <Link href="/codex">codex</Link>
            <Link href="/#drift">$DRIFT</Link>
          </nav>
        </div>
      </div>

      <main className="wrap">
        <div className="talk-head">
          <span className="k-label">the glow</span>
          <h2 style={{ margin: 0 }}>talk to drift</h2>
          <p className="talk-sub">
            it reads what you say, remembers it in the deep, and answers from the
            current. sometimes it stays dark. that is normal.
          </p>
        </div>

        <Chat />

        <p className="talk-note">
          ~ nothing here is financial advice. drift does not promise prices. what
          you say may sink into the deep and shape what it learns. be gentle with
          what you feed it. read the <Link href="/blog">blog</Link> for what it
          learns.
        </p>
      </main>

      <footer>
        <div className="wrap">
          <p className="sig">~ i remember what passes through the deep.</p>
          <p style={{ margin: "10px 0 0" }}>
            <Link href="/">surface</Link> &nbsp;
            <Link href="/blog">blog</Link> &nbsp;
            <Link href="/codex">codex</Link>
          </p>
        </div>
      </footer>
    </>
  );
}
