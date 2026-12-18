-- =============================================================================
-- Row Level Security and table privileges
--
-- Threat model: the anon key ships inside the mobile app and the dashboard, so any
-- signed-in user can query PostgREST directly with their own token. These rules hold
-- even if the Fastify API is skipped entirely.
--
--   employee        → read their own profile, shifts, time entries and breaks; edit their own
--                     name and avatar. Time entries and breaks are written ONLY through the
--                     clock functions (next migration), which take the time from the database,
--                     so nobody can send made-up times.
--   manager / admin → read everything; create and update shifts; correct and approve entries
--                     through correct_time_entry() / approve_time_entry().
--   anon            → nothing.
-- =============================================================================

alter table public.profiles      enable row level security;
alter table public.break_rules   enable row level security;
alter table public.shifts        enable row level security;
alter table public.time_entries  enable row level security;
alter table public.breaks        enable row level security;

-- ---------------------------------------------------------------------------
-- Privileges (Supabase grants ALL on new tables by default; start from nothing)
-- ---------------------------------------------------------------------------
revoke all on public.profiles, public.break_rules, public.shifts, public.time_entries, public.breaks
  from anon, authenticated;

grant select on public.profiles to authenticated;
-- Role and weekly target can't be self-assigned.
grant update (name, avatar_path) on public.profiles to authenticated;

grant select on public.break_rules to authenticated;

grant select on public.shifts to authenticated;
grant insert (user_id, planned_start, planned_end, location) on public.shifts to authenticated;
grant update (planned_start, planned_end, location, cancelled_at) on public.shifts to authenticated;

grant select on public.time_entries to authenticated;
grant select on public.breaks to authenticated;

-- Even the service role can't write times directly: the API has no shortcut around the
-- clock functions. (The seed script connects as postgres, which owns the tables.)
revoke insert, update, delete, truncate on public.time_entries, public.breaks from service_role;

-- Internal functions are not callable by API roles.
revoke all on all functions in schema private from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Policies
-- ---------------------------------------------------------------------------

-- profiles
create policy "profiles: read own, managers read all"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_manager_or_admin()));

create policy "profiles: update own"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "profiles: auth server reads roles for the token hook"
  on public.profiles for select to supabase_auth_admin
  using (true);

-- break_rules: everyone signed in sees the rules (the app shows them on the clock screen).
create policy "break_rules: read by everyone signed in"
  on public.break_rules for select to authenticated
  using (true);

-- shifts
create policy "shifts: read own, managers read all"
  on public.shifts for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_manager_or_admin()));

create policy "shifts: managers create"
  on public.shifts for insert to authenticated
  with check ((select public.is_manager_or_admin()));

create policy "shifts: managers update"
  on public.shifts for update to authenticated
  using ((select public.is_manager_or_admin()))
  with check ((select public.is_manager_or_admin()));

-- time_entries
create policy "time_entries: read own, managers read all"
  on public.time_entries for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_manager_or_admin()));

-- breaks
create policy "breaks: read own, managers read all"
  on public.breaks for select to authenticated
  using (
    (select public.is_manager_or_admin())
    or exists (
      select 1
      from public.time_entries e
      where e.id = breaks.time_entry_id
        and e.user_id = (select auth.uid())
    )
  );
