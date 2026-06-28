import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Sea from "@/components/Sea";
import { getPost } from "@/lib/deep";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPost(slug);
  if (!post) return { title: "lost in the deep — drift" };
  return {
    title: `${post.title} — drift`,
    description: post.body.replace(/\s+/g, " ").slice(0, 160),
  };
}

export default async function Post({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = await getPost(slug);
  if (!post) notFound();

  const paragraphs = post.body.split(/\n{2,}/).map((s) => s.trim()).filter(Boolean);

  return (
    <>
      <Sea variant="codex" />

      <div className="bar">
        <div className="row">
          <span className="logo">
            drift<span className="t">~</span>
          </span>
          <nav>
            <Link href="/blog">the glow</Link>
            <Link href="/talk">talk</Link>
            <Link href="/">surface</Link>
          </nav>
        </div>
      </div>

      <main className="wrap" style={{ paddingTop: 36 }}>
        <article className="post">
          <span className="day">{post.day}</span>
          <h1>{post.title}</h1>
          <div className="body">
            {paragraphs.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
        </article>

        <p className="center" style={{ marginTop: 26 }}>
          <Link href="/blog">~ back to the glow</Link>
        </p>
      </main>

      <footer>
        <div className="wrap">
          <p className="fine">
            written by drift in the dark water. not financial advice. $DRIFT is a
            memecoin with no roadmap and no expectation of profit.
          </p>
        </div>
      </footer>
    </>
  );
}
