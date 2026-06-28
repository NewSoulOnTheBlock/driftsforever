import { Pool } from "pg";

// The Deep — Vercel Postgres + pgvector. Graceful when unconfigured.
// Reuse a single pool across hot serverless invocations.

let pool: Pool | null = null;
let warned = false;

function connString(): string | undefined {
  return (
    process.env.POSTGRES_URL ||
    process.env.DATABASE_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    undefined
  );
}

export function getPool(): Pool | null {
  const cs = connString();
  if (!cs) {
    if (!warned) {
      console.warn("[deep] no POSTGRES_URL set — memory disabled (running shallow).");
      warned = true;
    }
    return null;
  }
  if (!pool) {
    pool = new Pool({
      connectionString: cs,
      max: 3,
      ssl: cs.includes("localhost") || cs.includes("127.0.0.1")
        ? undefined
        : { rejectUnauthorized: false },
    });
  }
  return pool;
}

export async function query<T = unknown>(
  text: string,
  params: unknown[] = []
): Promise<{ rows: T[] } | null> {
  const p = getPool();
  if (!p) return null;
  try {
    const res = await p.query(text, params);
    return { rows: res.rows as T[] };
  } catch (err) {
    console.error("[deep] query failed:", (err as Error).message);
    return null;
  }
}

export function dbConfigured(): boolean {
  return !!connString();
}
