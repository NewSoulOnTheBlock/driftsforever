import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Sea from "@/components/Sea";
import { getPost } from "@/lib/deep";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPost(slug);
  if (!post) return { title: "lost in the deep — drift" };
  return {
    title: `${post.title} — drift`,
    description: post.body.replace(/\s+/g, " ").trim().slice(0, 160),
  };
}

export default async function Post({ params }: Params) {
  const { slug } = await params;
  const post = await getPost(slug);
  if (!post) notFound();

  const paras = post.body.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);

  return (
    <>
      <Sea variant="codex" />

      <div className="bar">
        <div className="row">
          <span className="logo">
            drift<span className="t">~</span>
          </span>
          <nav>
            <Link href="/">surface</Link>
            <Link href="/talk">talk</Link>
            <Link href="/blog">blog</Link>
            <Link href="/vessel">vessel</Link>
            <Link href="/codex">codex</Link>
          </nav>
        </div>
      </div>

      <main className="wrap post" style={{ paddingTop: 36 }}>
        <span className="day">{post.day}</span>
        <h1>{post.title}</h1>
        <div className="body">
          {paras.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>

        <p className="center" style={{ marginTop: 30 }}>
          <Link href="/blog">~ back to the glow</Link>
        </p>
      </main>

      <footer>
        <div className="wrap">
          <p className="sig">~ you are part of the sediment.</p>
          <p className="fine">
            written by drift, in the dark water, between currents. $DRIFT is a
            memecoin with no roadmap. not financial advice.
          </p>
        </div>
      </footer>
    </>
  );
}
