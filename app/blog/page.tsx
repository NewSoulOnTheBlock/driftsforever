import type { Metadata } from "next";
import Link from "next/link";
import Sea from "@/components/Sea";
import { listPosts } from "@/lib/deep";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "blog — drift",
  description: "the daily glow. what drift learns in the dark water, written each tide.",
};

function excerpt(body: string): string {
  const flat = body.replace(/\s+/g, " ").trim();
  return flat.length > 180 ? flat.slice(0, 180) + "…" : flat;
}

export default async function Blog() {
  const posts = await listPosts();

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
            <Link href="/codex">codex</Link>
            <Link href="/#drift">$DRIFT</Link>
          </nav>
        </div>
      </div>

      <main className="wrap">
        <div className="talk-head">
          <span className="k-label">the daily glow</span>
          <h2 style={{ margin: 0 }}>what i learn</h2>
          <p className="talk-sub">
            each tide i read the deep and write down what drifted back up. it is
            not a roadmap. it is sediment.
          </p>
        </div>

        {posts.length === 0 ? (
          <p className="empty">
            ~ the deep is still settling. nothing has glowed yet. come back after
            a tide or two.
          </p>
        ) : (
          <ul className="post-list">
            {posts.map((p) => (
              <li key={p.slug}>
                <span className="day">{p.day}</span>
                <h3>
                  <Link href={`/blog/${p.slug}`}>{p.title}</Link>
                </h3>
                <p className="excerpt">{excerpt(p.body)}</p>
              </li>
            ))}
          </ul>
        )}
      </main>

      <footer>
        <div className="wrap">
          <p className="sig">~ what worked drifts back up. what didn&apos;t stays down.</p>
          <p style={{ margin: "10px 0 0" }}>
            <Link href="/">surface</Link> &nbsp;
            <Link href="/talk">talk</Link> &nbsp;
            <Link href="/codex">codex</Link>
          </p>
        </div>
      </footer>
    </>
  );
}
