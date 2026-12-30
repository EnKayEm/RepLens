-- =============================================================================
-- RepLens — complete database schema (Stage 1 + Stage 2 + Stage 3)
-- Paste the whole file into Supabase Dashboard → SQL Editor → Run.
-- The script is idempotent: it can be re-run safely.
-- =============================================================================

create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- Enums
-- -----------------------------------------------------------------------------
do $$ begin
  create type public.load_unit as enum ('kg', 'plates', 'bw_plus');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.meal_source as enum ('ai_photo', 'ai_suggestion', 'barcode', 'favorite', 'manual');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.gender as enum ('male', 'female', 'other');
exception when duplicate_object then null; end $$;

-- -----------------------------------------------------------------------------
-- Helpers
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- =============================================================================
-- 1. user_profile (Stage 1 / 2 / 3)
-- =============================================================================
create table if not exists public.user_profile (
  user_id              uuid primary key references auth.users (id) on delete cascade,
  display_name         text,
  height_cm            numeric(5,1) check (height_cm is null or height_cm between 80 and 260),
  sex                  text not null default 'male' check (sex in ('male', 'female')),
  birth_year           integer check (birth_year is null or birth_year between 1900 and 2100),
  birth_date           date,
  gender               public.gender,
  kcal_target          integer check (kcal_target is null or kcal_target between 0 and 10000),
  protein_target       integer check (protein_target is null or protein_target >= 0),
  carbs_target         integer check (carbs_target is null or carbs_target >= 0),
  fat_target           integer check (fat_target is null or fat_target >= 0),
  weekly_workout_goal  smallint not null default 3 check (weekly_workout_goal between 0 and 14),
  -- Structured preferences for the Stage 2 AI meal advisor:
  -- {"disliked_foods": ["brokuły"], "allergies": ["orzechy"], "kitchen_equipment": ["Air Fryer"], "diet_notes": "..."}
  dietary_preferences  jsonb not null default '{"disliked_foods": [], "allergies": [], "kitchen_equipment": [], "diet_notes": ""}'::jsonb,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

drop trigger if exists trg_user_profile_updated_at on public.user_profile;
create trigger trg_user_profile_updated_at
  before update on public.user_profile
  for each row execute function public.set_updated_at();

-- Automatically create an empty profile when a new auth user signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.user_profile (user_id) values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- =============================================================================
-- 2. exercises (global rows have user_id = null, custom rows belong to a user)
-- =============================================================================
create table if not exists public.exercises (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid references auth.users (id) on delete cascade,
  name               text not null check (char_length(name) between 1 and 120),
  load_unit          public.load_unit not null default 'kg',
  primary_muscles    text[] not null default '{}',
  secondary_muscles  text[] not null default '{}',
  equipment_note     text,
  is_custom          boolean not null default false,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint exercises_custom_owner check (
    (is_custom = false and user_id is null) or (is_custom = true and user_id is not null)
  )
);

create unique index if not exists exercises_global_name_uq
  on public.exercises (lower(name)) where user_id is null;
create unique index if not exists exercises_user_name_uq
  on public.exercises (user_id, lower(name)) where user_id is not null;
create index if not exists exercises_primary_muscles_gin
  on public.exercises using gin (primary_muscles);

drop trigger if exists trg_exercises_updated_at on public.exercises;
create trigger trg_exercises_updated_at
  before update on public.exercises
  for each row execute function public.set_updated_at();

-- =============================================================================
-- 3. workout_templates & template_exercises
-- =============================================================================
create table if not exists public.workout_templates (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 80),
  notes       text,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists workout_templates_user_idx on public.workout_templates (user_id, sort_order);

drop trigger if exists trg_workout_templates_updated_at on public.workout_templates;
create trigger trg_workout_templates_updated_at
  before update on public.workout_templates
  for each row execute function public.set_updated_at();

create table if not exists public.template_exercises (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  template_id      uuid not null references public.workout_templates (id) on delete cascade,
  exercise_id      uuid not null references public.exercises (id) on delete cascade,
  position         integer not null default 0,
  target_sets      smallint not null default 3 check (target_sets between 1 and 20),
  target_reps_min  smallint check (target_reps_min is null or target_reps_min between 1 and 100),
  target_reps_max  smallint check (target_reps_max is null or target_reps_max between 1 and 100),
  rest_seconds     smallint check (rest_seconds is null or rest_seconds between 0 and 900),
  notes            text,
  created_at       timestamptz not null default now(),
  constraint template_exercises_reps_range check (
    target_reps_min is null or target_reps_max is null or target_reps_min <= target_reps_max
  )
);

create index if not exists template_exercises_template_idx on public.template_exercises (template_id, position);

-- =============================================================================
-- 4. workouts
-- =============================================================================
create table if not exists public.workouts (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  template_id  uuid references public.workout_templates (id) on delete set null,
  name         text not null default 'Trening',
  started_at   timestamptz not null default now(),
  finished_at  timestamptz,
  notes        text,
  created_at   timestamptz not null default now(),
  constraint workouts_time_order check (finished_at is null or finished_at >= started_at)
);

create index if not exists workouts_user_started_idx on public.workouts (user_id, started_at desc);
create index if not exists workouts_user_finished_idx on public.workouts (user_id, finished_at desc);

-- =============================================================================
-- 5. workout_sets
-- =============================================================================
create table if not exists public.workout_sets (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workout_id      uuid not null references public.workouts (id) on delete cascade,
  exercise_id     uuid not null references public.exercises (id) on delete restrict,
  exercise_order  integer not null default 0,    -- position of the exercise inside the workout
  set_order       integer not null default 1,    -- 1-based set number for this exercise
  load_value      numeric(6,2) check (load_value is null or load_value >= 0), -- kg / plates (6.5) / added kg
  reps            integer check (reps is null or reps between 0 and 1000),
  rir             integer check (rir is null or rir between 0 and 10),
  is_warmup       boolean not null default false,
  is_completed    boolean not null default false,
  created_at      timestamptz not null default now()
);

create index if not exists workout_sets_workout_idx on public.workout_sets (workout_id, exercise_order, set_order);
create index if not exists workout_sets_exercise_idx on public.workout_sets (user_id, exercise_id);

-- =============================================================================
-- 6. body_metrics (Stage 3)
-- =============================================================================
create table if not exists public.body_metrics (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  measured_date  date not null default current_date,
  measured_at    date not null default current_date,
  weight_kg      numeric(5,2) check (weight_kg is null or weight_kg between 20 and 400),
  neck_cm        numeric(5,1) check (neck_cm is null or neck_cm between 15 and 80),
  waist_cm       numeric(5,1) check (waist_cm is null or waist_cm between 30 and 250),
  hips_cm        numeric(5,1) check (hips_cm is null or hips_cm between 40 and 250),
  chest_cm       numeric(5,1) check (chest_cm is null or chest_cm between 40 and 250),
  bicep_cm       numeric(5,1) check (bicep_cm is null or bicep_cm between 10 and 80),
  biceps_cm      numeric(5,1) check (biceps_cm is null or biceps_cm between 10 and 80),
  thigh_cm       numeric(5,1) check (thigh_cm is null or thigh_cm between 20 and 120),
  notes          text,
  created_at     timestamptz not null default now()
);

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

create index if not exists body_metrics_user_date_idx on public.body_metrics (user_id, measured_date desc);

-- =============================================================================
-- 7. meals & favorite_meals (Stage 2)
-- =============================================================================
create table if not exists public.meals (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  eaten_at    timestamptz not null default now(),
  name        text not null check (char_length(name) between 1 and 160),
  source      public.meal_source not null default 'manual',
  kcal        numeric(7,1) not null default 0 check (kcal >= 0),
  protein     numeric(6,1) not null default 0 check (protein >= 0),
  carbs       numeric(6,1) not null default 0 check (carbs >= 0),
  fat         numeric(6,1) not null default 0 check (fat >= 0),
  items       jsonb,       -- detailed ingredient list returned by Gemini structured output
  raw_input   text,        -- user description / barcode / prompt
  ai_notes    text,        -- assumptions reported by the model
  confidence  text check (confidence is null or confidence in ('low', 'medium', 'high')),
  barcode     text,
  created_at  timestamptz not null default now()
);

create index if not exists meals_user_eaten_idx on public.meals (user_id, eaten_at desc);

create table if not exists public.favorite_meals (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 160),
  source      public.meal_source not null default 'favorite',
  kcal        numeric(7,1) not null default 0 check (kcal >= 0),
  protein     numeric(6,1) not null default 0 check (protein >= 0),
  carbs       numeric(6,1) not null default 0 check (carbs >= 0),
  fat         numeric(6,1) not null default 0 check (fat >= 0),
  items       jsonb,
  raw_input   text,
  ai_notes    text,
  use_count   integer not null default 0,
  last_used_at timestamptz,
  created_at  timestamptz not null default now()
);

create index if not exists favorite_meals_user_idx on public.favorite_meals (user_id, use_count desc);

-- =============================================================================
-- 8. ai_usage_logs (Stage 2 AI quota & usage tracking)
-- =============================================================================
create table if not exists public.ai_usage_logs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  action      text not null check (char_length(action) between 1 and 64),
  model       text not null check (char_length(model) between 1 and 80),
  created_at  timestamptz not null default now()
);

create index if not exists ai_usage_logs_user_created_idx
  on public.ai_usage_logs (user_id, created_at desc);

-- =============================================================================
-- 9. ai_weekly_reports (Stage 3 persisted AI Coach weekly summaries)
-- =============================================================================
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

-- =============================================================================
-- Row Level Security
-- =============================================================================
alter table public.user_profile       enable row level security;
alter table public.exercises          enable row level security;
alter table public.workout_templates  enable row level security;
alter table public.template_exercises enable row level security;
alter table public.workouts           enable row level security;
alter table public.workout_sets       enable row level security;
alter table public.body_metrics       enable row level security;
alter table public.meals              enable row level security;
alter table public.favorite_meals     enable row level security;
alter table public.ai_usage_logs      enable row level security;
alter table public.ai_weekly_reports  enable row level security;

-- Generic "owner only" policies for every user-owned table.
do $$
declare
  t text;
begin
  foreach t in array array[
    'user_profile', 'workout_templates', 'template_exercises', 'workouts',
    'workout_sets', 'body_metrics', 'meals', 'favorite_meals',
    'ai_usage_logs', 'ai_weekly_reports'
  ]
  loop
    execute format('drop policy if exists "%1$s_select_own" on public.%1$I', t);
    execute format('drop policy if exists "%1$s_insert_own" on public.%1$I', t);
    execute format('drop policy if exists "%1$s_update_own" on public.%1$I', t);
    execute format('drop policy if exists "%1$s_delete_own" on public.%1$I', t);

    execute format('create policy "%1$s_select_own" on public.%1$I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy "%1$s_insert_own" on public.%1$I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "%1$s_update_own" on public.%1$I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "%1$s_delete_own" on public.%1$I for delete to authenticated using ((select auth.uid()) = user_id)', t);
  end loop;
end $$;

-- exercises: everyone authenticated can read the global library, but only owners
-- can read / modify their custom exercises.
drop policy if exists "exercises_select_global_or_own" on public.exercises;
drop policy if exists "exercises_insert_own" on public.exercises;
drop policy if exists "exercises_update_own" on public.exercises;
drop policy if exists "exercises_delete_own" on public.exercises;

create policy "exercises_select_global_or_own" on public.exercises
  for select to authenticated
  using (user_id is null or (select auth.uid()) = user_id);

create policy "exercises_insert_own" on public.exercises
  for insert to authenticated
  with check ((select auth.uid()) = user_id and is_custom = true);

create policy "exercises_update_own" on public.exercises
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id and is_custom = true);

create policy "exercises_delete_own" on public.exercises
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- =============================================================================
-- RPC: Ghost Data — sets from the most recent finished workout for each exercise
-- Runs with the caller's privileges, so RLS still applies.
-- =============================================================================
create or replace function public.get_previous_sets(
  p_exercise_ids uuid[],
  p_exclude_workout uuid default null
)
returns table (
  exercise_id  uuid,
  workout_id   uuid,
  finished_at  timestamptz,
  set_order    integer,
  load_value   numeric,
  reps         integer,
  rir          integer,
  is_warmup    boolean
)
language sql
stable
security invoker
set search_path = public
as $$
  with last_workout as (
    select distinct on (s.exercise_id)
      s.exercise_id, w.id as workout_id, w.finished_at
    from public.workout_sets s
    join public.workouts w on w.id = s.workout_id
    where s.exercise_id = any (p_exercise_ids)
      and w.user_id = auth.uid()
      and w.finished_at is not null
      and s.is_completed
      and (p_exclude_workout is null or w.id <> p_exclude_workout)
    order by s.exercise_id, w.finished_at desc
  )
  select s.exercise_id, lw.workout_id, lw.finished_at,
         s.set_order, s.load_value, s.reps, s.rir, s.is_warmup
  from last_workout lw
  join public.workout_sets s
    on s.workout_id = lw.workout_id and s.exercise_id = lw.exercise_id
  where s.is_completed
  order by s.exercise_id, s.exercise_order, s.set_order;
$$;

grant execute on function public.get_previous_sets(uuid[], uuid) to authenticated;

-- =============================================================================
-- Stage 3 helper view: latest body weight (used by bw_plus exercises)
-- =============================================================================
create or replace view public.latest_body_weight
with (security_invoker = true) as
  select distinct on (user_id) user_id, measured_at, weight_kg
  from public.body_metrics
  where weight_kg is not null
  order by user_id, measured_date desc, created_at desc;
