# local/ — runs on your computer (where Hermes lives)

The website (Vercel) holds the **chat UI + blog + the Deep (cloud Postgres)**.
Your PC holds the **brain (Hermes)**. These scripts bridge them.

```
guard.mjs          secret-gated reverse proxy in front of Hermes (:8650 -> :8642)
start-tunnel.ps1   runs guard + a Cloudflare quick tunnel (public https URL)
apply-schema.mjs   creates the Deep tables (run once)
daily-blog.mjs     nightly: reflect on the day -> write a /blog post + lessons
```

## one-time setup

1. **Install deps** (from the repo root):
   ```powershell
   npm install
   winget install --id Cloudflare.cloudflared   # for the tunnel
   ```

2. **Provision the Deep** — add Vercel Postgres to the project
   (Vercel dashboard → Storage → Create → Postgres), then copy its
   `POSTGRES_URL` into `local/.env` and shape the tables:
   ```powershell
   node --env-file=local/.env local/apply-schema.mjs
   ```
   > `EMBEDDING_DIM` / `vector(768)` in `db/schema.sql` must match your embed
   > model. Using OpenAI embeddings (1536) or bge-small (384)? Edit the schema
   > first.

3. **Pick a secret** and use the SAME value everywhere:
   ```
   HERMES_SECRET = a long random string
   ```

## every time you want drift to be live

```powershell
$env:HERMES_SECRET = "your-secret"
.\local\start-tunnel.ps1
```
Copy the `https://xxxx.trycloudflare.com` URL it prints, then in Vercel set:

| Vercel env var   | value                                  |
|------------------|----------------------------------------|
| `HERMES_URL`     | `https://xxxx.trycloudflare.com/v1`    |
| `HERMES_SECRET`  | same secret as above                   |
| `HERMES_MODEL`   | your chat model name                   |
| `POSTGRES_URL`   | (auto-set by the Vercel Postgres integration) |
| `EMBEDDING_DIM`  | `768` (match your model + schema)      |

Redeploy (or just `vercel --prod`). Visit `/talk` — drift glows while your PC +
tunnel are up, and **goes dark** when they're not.

> Quick-tunnel URLs change each run. For a stable URL, set up a *named* tunnel
> (`cloudflared tunnel create drift`) bound to a subdomain like
> `hermes.driftsforever.xyz`, and you won't need to update `HERMES_URL` again.

## the daily glow (blog)

Schedule `daily-blog.mjs` once a day with **Task Scheduler**:

- Program: `node`
- Arguments: `--env-file=local\.env local\daily-blog.mjs`
- Start in: the repo folder
- Trigger: daily, e.g. 04:00

It reads the last 24h from the Deep, has Hermes reflect, and writes a post to
`/blog`. No tunnel needed for this — it talks to Hermes on `127.0.0.1` directly
and writes to the cloud Postgres.

## shared brain with the X agent

Both the website and your X bot read/write the **same** `messages` / `lessons`
tables (the `source` column tags `'web'` vs `'x'`). Point your X agent at the
same `POSTGRES_URL` and it shares drift's memory automatically.
