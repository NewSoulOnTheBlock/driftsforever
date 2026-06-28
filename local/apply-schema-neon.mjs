// local/apply-schema-neon.mjs — shape the PRODUCTION Deep (Neon) from db/schema.sql.
// Reads NEON_POSTGRES_URL straight from .env.local (no shell interpolation, which
// was corrupting the connection string). One-shot; safe to re-run (idempotent DDL).
import pg from "pg";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");

function readEnvVar(file, key) {
  const p = join(ROOT, file);
  if (!existsSync(p)) return undefined;
  for (const raw of readFileSync(p, "utf8").split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    if (line.slice(0, eq).trim() === key) {
      let v = line.slice(eq + 1).trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'")))
        v = v.slice(1, -1);
      return v;
    }
  }
  return undefined;
}

const cs = readEnvVar(".env.local", "NEON_POSTGRES_URL");
if (!cs) {
  console.error("✗ NEON_POSTGRES_URL not found in .env.local");
  process.exit(1);
}
// mask host for logging
const host = (cs.match(/@([^/:?]+)/) || [, "?"])[1];
console.log("→ shaping the Deep on Neon host:", host);

const schema = readFileSync(join(ROOT, "db", "schema.sql"), "utf8");
const client = new pg.Client({ connectionString: cs, ssl: { rejectUnauthorized: false } });

try {
  await client.connect();
  await client.query(schema);
  const tbls = await client.query(
    `select table_name from information_schema.tables where table_schema='public' order by 1`
  );
  const ext = await client.query(`select extname from pg_extension where extname='vector'`);
  const idx = await client.query(
    `select indexname from pg_indexes where schemaname='public' and indexname like '%embedding%' order by 1`
  );
  console.log("~ the deep is shaped (Neon).");
  console.log("  tables:    ", tbls.rows.map((x) => x.table_name).join(", ") || "(none)");
  console.log("  pgvector:  ", ext.rowCount ? "installed ✓" : "MISSING ✗");
  console.log("  hnsw idx:  ", idx.rows.map((x) => x.indexname).join(", ") || "(none)");
} catch (err) {
  console.error("✗ schema apply failed:", err.message);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
