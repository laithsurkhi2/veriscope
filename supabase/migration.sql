-- ============================================================
-- TRUTH.AI — Supabase Migration (clean slate)
-- Drops and recreates everything. Safe for dev — no data loss risk.
-- Run in: Supabase Dashboard → SQL Editor → New Query
-- ============================================================

-- ── Drop everything in reverse dependency order ───────────────
drop policy if exists "sources: read own verifications' sources" on sources;
drop policy if exists "verifications: read own by session" on verifications;

drop table if exists usage_events   cascade;
drop table if exists image_analyses cascade;
drop table if exists claims         cascade;
drop table if exists sources        cascade;
drop table if exists verifications  cascade;
drop table if exists user_profiles  cascade;

drop view if exists verification_summaries cascade;

drop function if exists increment_usage(uuid);
drop function if exists get_user_stats(uuid);
drop function if exists reset_monthly_usage();

drop type if exists verdict_label      cascade;
drop type if exists source_type        cascade;
drop type if exists image_final_verdict cascade;
drop type if exists usage_event_type   cascade;
drop type if exists user_plan          cascade;

-- ── Extensions ────────────────────────────────────────────────
create extension if not exists "pgcrypto";
create extension if not exists "uuid-ossp";

-- ── Enums ─────────────────────────────────────────────────────
create type verdict_label as enum (
  'TRUE', 'LIKELY_TRUE', 'MIXED', 'LIKELY_FALSE', 'FALSE', 'UNVERIFIABLE'
);

create type source_type as enum (
  'news_outlet', 'scientific_journal', 'government', 'ngo',
  'social_media', 'blog', 'wiki', 'official_statement', 'unknown'
);

create type image_final_verdict as enum (
  'real', 'misleading', 'ai_generated', 'manipulated', 'uncertain'
);

create type usage_event_type as enum (
  'verification_started', 'verification_completed',
  'image_uploaded', 'export_downloaded'
);

create type user_plan as enum (
  'free', 'pro', 'team', 'enterprise'
);

-- ── user_profiles ─────────────────────────────────────────────
create table user_profiles (
  id                            uuid primary key default gen_random_uuid(),
  clerk_user_id                 text unique,
  plan                          user_plan not null default 'free',
  verifications_used_this_month integer not null default 0,
  verifications_limit           integer not null default 10,
  created_at                    timestamptz not null default now(),
  updated_at                    timestamptz not null default now()
);

-- ── verifications ─────────────────────────────────────────────
create table verifications (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid references user_profiles(id) on delete set null,
  session_id       text,
  request_id       text not null unique,
  raw_input        text not null,
  input_type       text not null check (input_type in ('text', 'url', 'social_post', 'image')),
  status           text not null default 'pending' check (status in ('pending', 'processing', 'completed', 'error')),
  verdict_label    verdict_label,
  confidence_score smallint check (confidence_score between 0 and 100),
  short_summary    text,
  long_summary     text,
  nuances          text[],
  processing_ms    integer,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index verifications_session_id_idx on verifications(session_id);
create index verifications_user_id_idx    on verifications(user_id);
create index verifications_created_at_idx on verifications(created_at desc);

-- ── sources ───────────────────────────────────────────────────
create table sources (
  id                uuid primary key default gen_random_uuid(),
  verification_id   uuid not null references verifications(id) on delete cascade,
  url               text not null,
  domain            text not null,
  title             text not null,
  snippet           text not null,
  full_text         text,
  published_at      timestamptz,
  fetched_at        timestamptz not null default now(),
  source_type       source_type not null default 'unknown',
  language          text not null default 'en',
  authors           text[] not null default '{}',
  stance            text not null check (stance in ('supports', 'contradicts', 'neutral', 'unrelated')),
  relevance_score   smallint not null check (relevance_score between 0 and 100),
  credibility_score smallint not null check (credibility_score between 0 and 100),
  composite_score   smallint not null check (composite_score between 0 and 100),
  rank_position     smallint not null,
  ranking_factors   jsonb,
  created_at        timestamptz not null default now()
);

create index sources_verification_id_idx on sources(verification_id);

-- ── claims ────────────────────────────────────────────────────
create table claims (
  id               uuid primary key default gen_random_uuid(),
  verification_id  uuid not null references verifications(id) on delete cascade,
  raw_text         text not null,
  normalized_text  text not null,
  type             text not null check (type in ('factual', 'statistical', 'quote', 'predictive', 'image', 'unclassified')),
  language         text not null default 'en',
  entities         jsonb not null default '[]',
  keywords         text[] not null default '{}',
  created_at       timestamptz not null default now()
);

create index claims_verification_id_idx on claims(verification_id);

-- ── image_analyses ────────────────────────────────────────────
create table image_analyses (
  id                      uuid primary key default gen_random_uuid(),
  verification_id         uuid not null unique references verifications(id) on delete cascade,
  storage_path            text,
  filename                text,
  width_px                integer,
  height_px               integer,
  format                  text check (format in ('jpeg', 'png', 'webp', 'gif', 'avif')),
  size_bytes              integer,
  has_exif                boolean not null default false,
  ai_generated            boolean,
  ai_confidence           smallint check (ai_confidence between 0 and 100),
  manipulated             boolean,
  manipulation_confidence smallint check (manipulation_confidence between 0 and 100),
  final_verdict           image_final_verdict,
  final_summary           text,
  image_description       text,
  extracted_claims        text[],
  processing_ms           integer,
  created_at              timestamptz not null default now()
);

-- ── usage_events ──────────────────────────────────────────────
create table usage_events (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid references user_profiles(id) on delete set null,
  session_id       text,
  event_type       usage_event_type not null,
  verification_id  uuid references verifications(id) on delete set null,
  metadata         jsonb,
  created_at       timestamptz not null default now()
);

create index usage_events_user_id_idx    on usage_events(user_id);
create index usage_events_session_id_idx on usage_events(session_id);
create index usage_events_created_at_idx on usage_events(created_at desc);

-- ── View ──────────────────────────────────────────────────────
create view verification_summaries as
  select
    v.id,
    v.user_id,
    v.session_id,
    v.raw_input,
    v.input_type,
    v.verdict_label,
    v.confidence_score,
    v.short_summary,
    v.status,
    count(s.id) as source_count,
    v.created_at
  from verifications v
  left join sources s on s.verification_id = v.id
  group by v.id;

-- ── Functions ─────────────────────────────────────────────────
create function increment_usage(p_user_id uuid)
returns table (allowed boolean, remaining integer)
language plpgsql security definer as $$
declare
  v_profile user_profiles%rowtype;
begin
  select * into v_profile from user_profiles where id = p_user_id for update;
  if not found then
    insert into user_profiles (id) values (p_user_id) returning * into v_profile;
  end if;
  if v_profile.verifications_used_this_month >= v_profile.verifications_limit then
    return query select false, 0;
    return;
  end if;
  update user_profiles
  set verifications_used_this_month = verifications_used_this_month + 1, updated_at = now()
  where id = p_user_id;
  return query select true, (v_profile.verifications_limit - v_profile.verifications_used_this_month - 1);
end;
$$;

create function get_user_stats(p_user_id uuid)
returns table (total_verifications bigint, this_month bigint, plan text, remaining integer)
language plpgsql security definer as $$
declare
  v_profile user_profiles%rowtype;
begin
  select * into v_profile from user_profiles where id = p_user_id;
  if not found then
    return query select 0::bigint, 0::bigint, 'free'::text, 10;
    return;
  end if;
  return query
    select
      count(v.id),
      count(v.id) filter (where v.created_at > date_trunc('month', now())),
      v_profile.plan::text,
      (v_profile.verifications_limit - v_profile.verifications_used_this_month)
    from verifications v where v.user_id = p_user_id;
end;
$$;

create function reset_monthly_usage()
returns void language sql security definer as $$
  update user_profiles set verifications_used_this_month = 0, updated_at = now();
$$;

-- ── Row Level Security ────────────────────────────────────────
alter table user_profiles  enable row level security;
alter table verifications  enable row level security;
alter table sources        enable row level security;
alter table claims         enable row level security;
alter table image_analyses enable row level security;
alter table usage_events   enable row level security;

create policy "verifications: read own by session"
  on verifications for select
  using (session_id = current_setting('app.session_id', true));

create policy "sources: read own"
  on sources for select
  using (
    verification_id in (
      select id from verifications
      where session_id = current_setting('app.session_id', true)
    )
  );
