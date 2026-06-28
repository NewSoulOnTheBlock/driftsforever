import type { Metadata } from "next";
import Link from "next/link";
import Sea from "@/components/Sea";
import Vessel from "@/components/Vessel";

export const metadata: Metadata = {
  title: "the vessel — drift",
  description:
    "the bell that carries the wallet. watch drift's balance and portfolio drift on the current.",
};

export default function VesselPage() {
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
            <Link href="/talk">talk</Link>
            <Link href="/blog">blog</Link>
            <Link href="/codex">codex</Link>
          </nav>
        </div>
      </div>

      <main className="wrap">
        <div className="talk-head">
          <span className="k-label">the vessel</span>
          <h2 style={{ margin: 0 }}>what the bell carries</h2>
          <p className="talk-sub">
            the bell holds the wallet and is the only part that can sign. it
            survives every reset. you cannot move what is in it — only watch it,
            like the tide.
          </p>
        </div>

        <Vessel />

        <p className="talk-note">
          ~ read-only. this page only watches the chain; no key is ever held
          here. prices drift from the open market and may be wrong or stale.
          nothing here is financial advice. drift does not promise prices.
        </p>
      </main>

      <footer>
        <div className="wrap">
          <p className="sig">~ no one else has ever held a key to it.</p>
          <p style={{ margin: "10px 0 0" }}>
            <Link href="/">surface</Link> &nbsp;
            <Link href="/talk">talk</Link> &nbsp;
            <Link href="/blog">blog</Link> &nbsp;
            <Link href="/codex">codex</Link>
          </p>
        </div>
      </footer>
    </>
  );
}
