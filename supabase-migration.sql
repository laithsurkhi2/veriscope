-- ─────────────────────────────────────────────────────────────
-- TRUTH.AI — Supabase Database Migration
-- Run in: Supabase Dashboard → SQL Editor
-- Or via CLI: supabase db push
-- ─────────────────────────────────────────────────────────────

-- Enable UUID generation
create extension if not exists "pgcrypto";

-- ─────────────────────────────────────────────────────────────
-- ENUMS
-- ─────────────────────────────────────────────────────────────

create type verdict_label as enum (
  'TRUE', 'MOSTLY_TRUE', 'MIXED', 'MOSTLY_FALSE',
  'FALSE', 'UNVERIFIABLE', 'SATIRE', 'OUTDATED'
);

create type source_type as enum (
  'news_outlet', 'scientific_journal', 'government', 'ngo',
  'social_media', 'blog', 'wiki', 'official_statement', 'unknown'
);

create type image_assessment_verdict as enum (
  'authentic', 'likely_ai', 'likely_manipulated',
  'out_of_context', 'unverifiable'
);

create type usage_event_type as enum (
  'verification_started', 'verification_completed',
  'image_uploaded', 'export_downloaded'
);

create type user_plan as enum (
  'free', 'pro', 'team', 'enterprise'
);

create type verification_status as enum (
  'pending', 'processing', 'completed', 'error'
);

create type input_type as enum (
  'text', 'url', 'social_post', 'image'
);

create type claim_type as enum (
  'factual', 'statistical', 'quote', 'predictive', 'image', 'unclassified'
);

create type source_stance as enum (
  'supports', 'contradicts', 'neutral', 'unrelated'
);

-- ─────────────────────────────────────────────────────────────
-- TABLES
-- ─────────────────────────────────────────────────────────────

-- user_profiles
-- Mirrors Clerk user data; id = Clerk's user.id (passed as JWT sub)
create table public.user_profiles (
  id                              text primary key,  -- Clerk user ID
  clerk_user_id                   text unique not null,
  plan                            user_plan not null default 'free',
  verifications_used_this_month   integer not null default 0,
  verifications_limit             integer not null default 50,
  created_at                      timestamptz not null default now(),
  updated_at                      timestamptz not null default now()
);

-- verifications
create table public.verifications (
  id                  uuid primary key default gen_random_uuid(),
  user_id             text not null references public.user_profiles(id) on delete cascade,
  request_id          uuid unique not null default gen_random_uuid(),
  raw_input           text not null,
  input_type          input_type not null,
  status              verification_status not null default 'pending',
  verdict_label       verdict_label,
  confidence_score    smallint check (confidence_score between 0 and 100),
  short_summary       varchar(160),
  long_summary        text,
  nuances             text[],
  processing_ms       integer,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

-- claims
create table public.claims (
  id                  uuid primary key default gen_random_uuid(),
  verification_id     uuid not null references public.verifications(id) on delete cascade,
  raw_text            text not null,
  normalized_text     text not null,
  type                claim_type not null default 'unclassified',
  language            varchar(20) not null default 'en',
  entities            jsonb not null default '[]',
  keywords            text[] not null default '{}',
  created_at          timestamptz not null default now()
);

-- sources
create table public.sources (
  id                  uuid primary key default gen_random_uuid(),
  verification_id     uuid not null references public.verifications(id) on delete cascade,
  url                 text not null,
  domain              text not null,
  title               text not null,
  snippet             text not null,
  full_text           text,
  published_at        timestamptz,
  fetched_at          timestamptz not null default now(),
  source_type         source_type not null default 'unknown',
  language            varchar(20) not null default 'en',
  authors             text[] not null default '{}',
  stance              source_stance not null default 'neutral',
  relevance_score     smallint not null check (relevance_score between 0 and 100),
  credibility_score   smallint not null check (credibility_score between 0 and 100),
  composite_score     smallint not null check (composite_score between 0 and 100),
  rank_position       smallint not null,
  ranking_factors     jsonb not null default '{}',
  created_at          timestamptz not null default now()
);

-- image_analyses
create table public.image_analyses (
  id                          uuid primary key default gen_random_uuid(),
  verification_id             uuid not null references public.verifications(id) on delete cascade,
  storage_path                text not null,  -- path in Supabase Storage
  width_px                    integer not null,
  height_px                   integer not null,
  format                      varchar(10) not null,
  size_bytes                  integer not null,
  has_exif                    boolean not null default false,
  exif_data                   jsonb,
  ai_generated                boolean,
  ai_confidence               smallint check (ai_confidence between 0 and 100),
  manipulated                 boolean,
  manipulation_confidence     smallint check (manipulation_confidence between 0 and 100),
  assessment_verdict          image_assessment_verdict,
  assessment_confidence       smallint check (assessment_confidence between 0 and 100),
  reverse_search_results      jsonb,
  processing_ms               integer,
  created_at                  timestamptz not null default now()
);

-- usage_events  (append-only audit log)
create table public.usage_events (
  id                  uuid primary key default gen_random_uuid(),
  user_id             text not null references public.user_profiles(id) on delete cascade,
  event_type          usage_event_type not null,
  verification_id     uuid references public.verifications(id) on delete set null,
  metadata            jsonb,
  created_at          timestamptz not null default now()
);

-- ─────────────────────────────────────────────────────────────
-- INDEXES
-- ─────────────────────────────────────────────────────────────

-- verifications — primary access patterns
create index idx_verifications_user_id         on public.verifications(user_id);
create index idx_verifications_created_at      on public.verifications(created_at desc);
create index idx_verifications_status          on public.verifications(status) where status in ('pending', 'processing');
create index idx_verifications_verdict_label   on public.verifications(verdict_label) where verdict_label is not null;

-- sources — fetched by verification_id, sorted by rank
create index idx_sources_verification_id       on public.sources(verification_id);
create index idx_sources_composite_score       on public.sources(verification_id, composite_score desc);

-- claims
create index idx_claims_verification_id        on public.claims(verification_id);

-- image_analyses
create index idx_image_analyses_verification_id on public.image_analyses(verification_id);

-- usage_events — for analytics queries
create index idx_usage_events_user_id          on public.usage_events(user_id);
create index idx_usage_events_created_at       on public.usage_events(created_at desc);

-- ─────────────────────────────────────────────────────────────
-- UPDATED_AT TRIGGER
-- ─────────────────────────────────────────────────────────────

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger set_verifications_updated_at
  before update on public.verifications
  for each row execute function public.set_updated_at();

create trigger set_user_profiles_updated_at
  before update on public.user_profiles
  for each row execute function public.set_updated_at();

-- ─────────────────────────────────────────────────────────────
-- USAGE FUNCTIONS
-- ─────────────────────────────────────────────────────────────

-- Atomically increments usage counter and checks quota.
-- Returns allowed=true if the user is under their limit.
create or replace function public.increment_usage(p_user_id text)
returns table(allowed boolean, remaining integer)
language plpgsql security definer as $$
declare
  v_used    integer;
  v_limit   integer;
begin
  select verifications_used_this_month, verifications_limit
  into   v_used, v_limit
  from   public.user_profiles
  where  id = p_user_id
  for update;

  if not found then
    return query select false, 0;
    return;
  end if;

  if v_used >= v_limit then
    return query select false, 0;
    return;
  end if;

  update public.user_profiles
  set    verifications_used_this_month = verifications_used_this_month + 1,
         updated_at = now()
  where  id = p_user_id;

  return query select true, (v_limit - v_used - 1);
end;
$$;

-- Returns usage stats for a user profile.
create or replace function public.get_user_stats(p_user_id text)
returns table(
  total_verifications bigint,
  this_month          integer,
  plan                text,
  remaining           integer
)
language sql security definer as $$
  select
    (select count(*) from public.verifications where user_id = p_user_id) as total_verifications,
    up.verifications_used_this_month                                       as this_month,
    up.plan::text                                                          as plan,
    greatest(0, up.verifications_limit - up.verifications_used_this_month) as remaining
  from public.user_profiles up
  where up.id = p_user_id;
$$;

-- Monthly reset cron (schedule via pg_cron or Supabase scheduled functions)
create or replace function public.reset_monthly_usage()
returns void language sql security definer as $$
  update public.user_profiles
  set    verifications_used_this_month = 0,
         updated_at = now();
$$;

-- ─────────────────────────────────────────────────────────────
-- VIEWS
-- ─────────────────────────────────────────────────────────────

create or replace view public.verification_summaries as
  select
    v.id,
    v.user_id,
    v.raw_input,
    v.input_type,
    v.verdict_label,
    v.confidence_score,
    v.short_summary,
    v.status,
    (select count(*) from public.sources s where s.verification_id = v.id)::integer as source_count,
    v.created_at
  from public.verifications v;

-- ─────────────────────────────────────────────────────────────
-- ROW-LEVEL SECURITY
-- ─────────────────────────────────────────────────────────────

alter table public.user_profiles    enable row level security;
alter table public.verifications    enable row level security;
alter table public.claims           enable row level security;
alter table public.sources          enable row level security;
alter table public.image_analyses   enable row level security;
alter table public.usage_events     enable row level security;

-- Helper: extract Clerk user ID from JWT claims
-- Clerk sets sub = user_id in the JWT
create or replace function public.current_user_id()
returns text language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claims', true)::json->>'sub', ''),
    nullif(current_setting('request.jwt.claim.sub', true), '')
  );
$$;

-- user_profiles
create policy "Users read own profile"
  on public.user_profiles for select
  using (id = public.current_user_id());

create policy "Users update own profile"
  on public.user_profiles for update
  using (id = public.current_user_id());

-- verifications
create policy "Users read own verifications"
  on public.verifications for select
  using (user_id = public.current_user_id());

create policy "Users insert own verifications"
  on public.verifications for insert
  with check (user_id = public.current_user_id());

-- claims (read-only for users)
create policy "Users read claims for own verifications"
  on public.claims for select
  using (
    exists (
      select 1 from public.verifications v
      where v.id = claims.verification_id
        and v.user_id = public.current_user_id()
    )
  );

-- sources
create policy "Users read sources for own verifications"
  on public.sources for select
  using (
    exists (
      select 1 from public.verifications v
      where v.id = sources.verification_id
        and v.user_id = public.current_user_id()
    )
  );

-- image_analyses
create policy "Users read image analyses for own verifications"
  on public.image_analyses for select
  using (
    exists (
      select 1 from public.verifications v
      where v.id = image_analyses.verification_id
        and v.user_id = public.current_user_id()
    )
  );

-- usage_events (insert only — no update/delete)
create policy "Users insert own usage events"
  on public.usage_events for insert
  with check (user_id = public.current_user_id());

create policy "Users read own usage events"
  on public.usage_events for select
  using (user_id = public.current_user_id());

-- ─────────────────────────────────────────────────────────────
-- STORAGE BUCKET  (images)
-- ─────────────────────────────────────────────────────────────
-- Run separately in Supabase Dashboard → Storage or via CLI:
--
-- insert into storage.buckets (id, name, public)
-- values ('verification-images', 'verification-images', false);
--
-- create policy "Users upload own images"
--   on storage.objects for insert
--   with check (
--     bucket_id = 'verification-images'
--     and (storage.foldername(name))[1] = public.current_user_id()
--   );
--
-- create policy "Users read own images"
--   on storage.objects for select
--   using (
--     bucket_id = 'verification-images'
--     and (storage.foldername(name))[1] = public.current_user_id()
--   );
