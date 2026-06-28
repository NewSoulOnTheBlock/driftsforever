import { readFileSync } from "node:fs";
import pg from "pg";

// --- parse .env.local (CRLF-safe, quote-stripping) ---
const env = {};
for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (!m) continue;
  let v = m[2].trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
  env[m[1]] = v;
}

const LOCAL = env.POSTGRES_URL;              // PGlite 127.0.0.1:5432
const NEON = env.NEON_POSTGRES_URL || env.DATABASE_URL;
if (!LOCAL || !NEON) { console.error("missing conn strings"); process.exit(1); }

const local = new pg.Client({ connectionString: LOCAL });
const neon = new pg.Client({ connectionString: NEON, ssl: { rejectUnauthorized: false } });

try {
  await local.connect();
  await neon.connect();

  const src = await local.query(
    "select slug, day, title, body, published, created_at from posts order by created_at"
  );
  console.log("  local posts to migrate:", src.rows.length);

  let inserted = 0, skipped = 0;
  for (const p of src.rows) {
    const r = await neon.query(
      `insert into posts (slug, day, title, body, published, created_at)
       values ($1,$2,$3,$4,$5,$6)
       on conflict (slug) do update set
         title = excluded.title,
         body = excluded.body,
         published = excluded.published,
         day = excluded.day
       returning (xmax = 0) as inserted`,
      [p.slug, p.day, p.title, p.body, p.published, p.created_at]
    );
    if (r.rows[0].inserted) inserted++; else skipped++;
    console.log(`   - ${p.slug} | ${p.published ? "pub" : "draft"} | ${p.body.length} chars | ${r.rows[0].inserted ? "INSERTED" : "updated"}`);
  }
  console.log(`  done. inserted=${inserted} updated=${skipped}`);

  const after = await neon.query("select count(*)::int as n, count(*) filter (where published)::int as pub from posts");
  console.log("  NEON now has", after.rows[0].n, "posts,", after.rows[0].pub, "published");
} catch (e) {
  console.error("  ERROR:", e.message);
  process.exitCode = 1;
} finally {
  await local.end().catch(() => {});
  await neon.end().catch(() => {});
}
