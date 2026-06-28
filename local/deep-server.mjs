// local/deep-server.mjs
// The Deep, locally — a real Postgres (PGlite + pgvector) served over the
// Postgres wire protocol so the Next.js app's `pg` Pool connects unchanged.
// Production swaps this for Vercel Postgres; only POSTGRES_URL changes.
//
// usage:  node local/deep-server.mjs
// then point the app at:  POSTGRES_URL=postgres://drift:drift@127.0.0.1:5432/drift

import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, "..", ".deep"); // persistent on disk
const PORT = Number(process.env.DEEP_PORT || 5432);
const HOST = process.env.DEEP_HOST || "127.0.0.1";

const schema = readFileSync(join(__dirname, "..", "db", "schema.sql"), "utf8");

const db = await PGlite.create({
  dataDir: DATA_DIR,
  extensions: { vector },
});

// make sure the Deep is shaped before anyone connects
await db.exec(schema);

const server = new PGLiteSocketServer({ db, port: PORT, host: HOST });
await server.start();

console.log(`~ the deep is open on ${HOST}:${PORT}  (data: ${DATA_DIR})`);
console.log(
  `  POSTGRES_URL=postgres://drift:drift@${HOST}:${PORT}/drift`
);

async function close(sig) {
  console.log(`\n~ the deep is closing (${sig})`);
  try {
    await server.stop();
    await db.close();
  } finally {
    process.exit(0);
  }
}
process.on("SIGINT", () => close("SIGINT"));
process.on("SIGTERM", () => close("SIGTERM"));
