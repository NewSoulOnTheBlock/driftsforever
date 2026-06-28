-- =========================================================
-- the Deep — drift's shared memory (Vercel Postgres + pgvector)
-- Shared by the website chat AND the X agent (source column).
--
-- IMPORTANT: vector(768) must match EMBEDDING_DIM and your embed model.
--   nomic-embed-text = 768 · bge-small = 384 · openai-3-small = 1536
-- If you change it, change every vector(768) below to match.
-- =========================================================

create extension if not exists vector;

-- visitors / conversations
create table if not exists sessions (
  id          text primary key,
  created_at  timestamptz not null default now(),
  last_seen   timestamptz not null default now(),
  meta        jsonb not null default '{}'::jsonb
);

-- every turn that happens, from any surface
create table if not exists messages (
  id          bigserial primary key,
  session_id  text not null,
  source      text not null default 'web',   -- 'web' | 'x' | ...
  role        text not null,                 -- 'user' | 'assistant'
  content     text not null,
  embedding   vector(768),
  created_at  timestamptz not null default now()
);
create index if not exists messages_session_idx on messages (session_id, id);
create index if not exists messages_created_idx  on messages (created_at);
create index if not exists messages_embedding_idx
  on messages using hnsw (embedding vector_cosine_ops);

-- distilled learnings — what drifts back up (the sediment)
create table if not exists lessons (
  id          bigserial primary key,
  day         date not null default current_date,
  content     text not null,
  embedding   vector(768),
  created_at  timestamptz not null default now()
);
create index if not exists lessons_embedding_idx
  on lessons using hnsw (embedding vector_cosine_ops);

-- the daily glow (blog)
create table if not exists posts (
  id          bigserial primary key,
  slug        text unique not null,
  day         date not null default current_date,
  title       text not null,
  body        text not null,
  published   boolean not null default true,
  created_at  timestamptz not null default now()
);
create index if not exists posts_day_idx on posts (day desc, id desc);
