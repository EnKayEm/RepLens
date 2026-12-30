-- =============================================================================
-- RepLens — Stage 2 Migration (AI Diet, Gemini Usage Logs & Dietary Preferences)
-- Safe & idempotent: run in Supabase Dashboard -> SQL Editor on an existing
-- Stage 1 database without losing any workouts, templates, or exercises.
-- =============================================================================

create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. ai_usage_logs — tracks Gemini AI invocations per user for monitoring/quotas
-- -----------------------------------------------------------------------------
create table if not exists public.ai_usage_logs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  action      text not null check (char_length(action) between 1 and 64),
  model       text not null check (char_length(model) between 1 and 80),
  created_at  timestamptz not null default now()
);

create index if not exists ai_usage_logs_user_created_idx
  on public.ai_usage_logs (user_id, created_at desc);

alter table public.ai_usage_logs enable row level security;

drop policy if exists "ai_usage_logs_select_own" on public.ai_usage_logs;
drop policy if exists "ai_usage_logs_insert_own" on public.ai_usage_logs;
drop policy if exists "ai_usage_logs_delete_own" on public.ai_usage_logs;

create policy "ai_usage_logs_select_own" on public.ai_usage_logs
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "ai_usage_logs_insert_own" on public.ai_usage_logs
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "ai_usage_logs_delete_own" on public.ai_usage_logs
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- -----------------------------------------------------------------------------
-- 2. user_profile.dietary_preferences — structured JSONB schema for Stage 2 AI:
--    {
--      "disliked_foods": string[],
--      "allergies": string[],
--      "kitchen_equipment": string[],
--      "diet_notes": string
--    }
-- -----------------------------------------------------------------------------
alter table public.user_profile
  alter column dietary_preferences
  set default '{"disliked_foods": [], "allergies": [], "kitchen_equipment": [], "diet_notes": ""}'::jsonb;

-- Ensure every existing auth user has a user_profile row
insert into public.user_profile (user_id)
select id from auth.users
on conflict (user_id) do nothing;

-- Normalize existing user_profile rows while preserving any previously stored values
update public.user_profile
set dietary_preferences = jsonb_build_object(
  'disliked_foods',
  coalesce(
    dietary_preferences -> 'disliked_foods',
    dietary_preferences -> 'disliked',
    '[]'::jsonb
  ),
  'allergies',
  coalesce(dietary_preferences -> 'allergies', '[]'::jsonb),
  'kitchen_equipment',
  coalesce(dietary_preferences -> 'kitchen_equipment', '[]'::jsonb),
  'diet_notes',
  coalesce(dietary_preferences -> 'diet_notes', '""'::jsonb)
)
where dietary_preferences is null
   or not (
     dietary_preferences ? 'disliked_foods'
     and dietary_preferences ? 'allergies'
     and dietary_preferences ? 'kitchen_equipment'
     and dietary_preferences ? 'diet_notes'
   );
