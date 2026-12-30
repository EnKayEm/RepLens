-- =============================================================================
-- RepLens — Stage 3 Migration (Body Composition, Full Circumferences & AI Weekly Reports)
-- Safe & idempotent: run in Supabase Dashboard -> SQL Editor on an existing
-- Stage 1 / Stage 2 database without losing any workouts, meals, or profiles.
-- =============================================================================

create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. user_profile — body composition calculator fields (height_cm, sex, birth_year)
-- -----------------------------------------------------------------------------
alter table public.user_profile
  add column if not exists height_cm numeric(5,1) check (height_cm is null or height_cm between 80 and 260);

alter table public.user_profile
  add column if not exists sex text not null default 'male' check (sex in ('male', 'female'));

alter table public.user_profile
  add column if not exists birth_year integer check (birth_year is null or birth_year between 1900 and 2100);

-- Backfill sex and birth_year from legacy Stage 1 gender / birth_date columns if present
update public.user_profile
set sex = gender::text
where gender in ('male', 'female') and sex <> gender::text;

update public.user_profile
set birth_year = extract(year from birth_date)::integer
where birth_date is not null and birth_year is null;

-- -----------------------------------------------------------------------------
-- 2. body_metrics — full circumference measurements + RLS
-- -----------------------------------------------------------------------------
alter table public.body_metrics
  add column if not exists measured_date date not null default current_date;

alter table public.body_metrics
  add column if not exists weight_kg numeric(5,2) check (weight_kg is null or weight_kg between 20 and 400);

alter table public.body_metrics
  add column if not exists neck_cm numeric(5,1) check (neck_cm is null or neck_cm between 15 and 80);

alter table public.body_metrics
  add column if not exists waist_cm numeric(5,1) check (waist_cm is null or waist_cm between 30 and 250);

alter table public.body_metrics
  add column if not exists hips_cm numeric(5,1) check (hips_cm is null or hips_cm between 40 and 250);

alter table public.body_metrics
  add column if not exists chest_cm numeric(5,1) check (chest_cm is null or chest_cm between 40 and 250);

alter table public.body_metrics
  add column if not exists bicep_cm numeric(5,1) check (bicep_cm is null or bicep_cm between 10 and 80);

alter table public.body_metrics
  add column if not exists thigh_cm numeric(5,1) check (thigh_cm is null or thigh_cm between 20 and 120);

alter table public.body_metrics
  add column if not exists notes text;

-- Backfill newly added columns from Stage 1 column names (measured_at / biceps_cm)
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'body_metrics' and column_name = 'measured_at'
  ) then
    execute 'update public.body_metrics set measured_date = measured_at where measured_at is not null';
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'body_metrics' and column_name = 'biceps_cm'
  ) then
    execute 'update public.body_metrics set bicep_cm = biceps_cm where bicep_cm is null and biceps_cm is not null';
  end if;
end $$;

-- Keep measured_date <-> measured_at and bicep_cm <-> biceps_cm mirrored automatically
create or replace function public.sync_body_metrics_columns()
returns trigger
language plpgsql
as $$
begin
  if new.measured_date is not null then
    new.measured_at := new.measured_date;
  elsif new.measured_at is not null then
    new.measured_date := new.measured_at;
  else
    new.measured_date := current_date;
    new.measured_at := current_date;
  end if;

  if new.bicep_cm is not null then
    new.biceps_cm := new.bicep_cm;
  elsif new.biceps_cm is not null then
    new.bicep_cm := new.biceps_cm;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_sync_body_metrics_columns on public.body_metrics;
create trigger trg_sync_body_metrics_columns
  before insert or update on public.body_metrics
  for each row execute function public.sync_body_metrics_columns();

create index if not exists body_metrics_user_measured_date_idx
  on public.body_metrics (user_id, measured_date desc);

alter table public.body_metrics enable row level security;

drop policy if exists "body_metrics_select_own" on public.body_metrics;
drop policy if exists "body_metrics_insert_own" on public.body_metrics;
drop policy if exists "body_metrics_update_own" on public.body_metrics;
drop policy if exists "body_metrics_delete_own" on public.body_metrics;

create policy "body_metrics_select_own" on public.body_metrics
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "body_metrics_insert_own" on public.body_metrics
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "body_metrics_update_own" on public.body_metrics
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "body_metrics_delete_own" on public.body_metrics
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- -----------------------------------------------------------------------------
-- 3. ai_weekly_reports — persisted weekly AI Coach summaries with RLS
-- -----------------------------------------------------------------------------
create table if not exists public.ai_weekly_reports (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  week_start   date not null,
  week_end     date not null,
  model        text not null,
  report_json  jsonb not null,
  created_at   timestamptz not null default now()
);

create index if not exists ai_weekly_reports_user_created_idx
  on public.ai_weekly_reports (user_id, created_at desc);

alter table public.ai_weekly_reports enable row level security;

drop policy if exists "ai_weekly_reports_select_own" on public.ai_weekly_reports;
drop policy if exists "ai_weekly_reports_insert_own" on public.ai_weekly_reports;
drop policy if exists "ai_weekly_reports_update_own" on public.ai_weekly_reports;
drop policy if exists "ai_weekly_reports_delete_own" on public.ai_weekly_reports;

create policy "ai_weekly_reports_select_own" on public.ai_weekly_reports
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "ai_weekly_reports_insert_own" on public.ai_weekly_reports
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "ai_weekly_reports_update_own" on public.ai_weekly_reports
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "ai_weekly_reports_delete_own" on public.ai_weekly_reports
  for delete to authenticated
  using ((select auth.uid()) = user_id);
