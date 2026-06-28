// apply-schema.mjs — shape the Deep. Runs db/schema.sql against POSTGRES_URL.
//
//   node --env-file=.env local/apply-schema.mjs
//   (or set POSTGRES_URL in your shell first)

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import pg from "pg";

const __dirname = dirname(fileURLToPath(import.meta.url));
const sql = readFileSync(join(__dirname, "..", "db", "schema.sql"), "utf8");

const cs = process.env.POSTGRES_URL || process.env.DATABASE_URL;
if (!cs) {
  console.error("set POSTGRES_URL (the Vercel Postgres connection string).");
  process.exit(1);
}

const local = cs.includes("localhost") || cs.includes("127.0.0.1");
const client = new pg.Client({
  connectionString: cs,
  ssl: local ? undefined : { rejectUnauthorized: false },
});

try {
  await client.connect();
  await client.query(sql);
  console.log("the deep is shaped. tables: sessions, messages, lessons, posts.");
} catch (err) {
  console.error("schema failed:", err.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
