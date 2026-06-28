// local/apply-schema.mjs
// Apply db/schema.sql to whatever POSTGRES_URL points at.
// Local: the PGlite deep-server already applies it on boot, so this is a no-op
//        safety net. Production (Vercel Postgres): this is how the Deep is shaped.
//
// usage:  npm run db:schema
//   reads POSTGRES_URL (or DATABASE_URL) from .env.local / .env / real env.

import pg from "pg";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");

// --- tiny .env loader (no dotenv dep) ---
function loadEnv(file) {
  const p = join(ROOT, file);
  if (!existsSync(p)) return;
  for (const raw of readFileSync(p, "utf8").split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const k = line.slice(0, eq).trim();
    let v = line.slice(eq + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'")))
      v = v.slice(1, -1);
    if (!(k in process.env)) process.env[k] = v;
  }
}
loadEnv(".env.local");
loadEnv(".env");

const cs =
  process.env.POSTGRES_URL ||
  process.env.DATABASE_URL ||
  process.env.POSTGRES_PRISMA_URL;

if (!cs) {
  console.error(
    "✗ no POSTGRES_URL set. point it at the Deep (local PGlite or Vercel Postgres) and retry."
  );
  process.exit(1);
}

const schema = readFileSync(join(ROOT, "db", "schema.sql"), "utf8");
const isLocal = cs.includes("localhost") || cs.includes("127.0.0.1");

const client = new pg.Client({
  connectionString: cs,
  ssl: isLocal ? undefined : { rejectUnauthorized: false },
});

try {
  await client.connect();
  await client.query(schema);
  const r = await client.query(
    `select table_name from information_schema.tables
     where table_schema='public' order by 1`
  );
  console.log(
    `~ the deep is shaped (${isLocal ? "local" : "remote"}). tables: ` +
      r.rows.map((x) => x.table_name).join(", ")
  );
} catch (err) {
  console.error("✗ schema apply failed:", err.message);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
