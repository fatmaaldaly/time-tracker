-- =============================================================================
-- Core schema: profiles, break_rules, shifts, time_entries, breaks
--
-- All times are timestamptz (stored in UTC). Days, weeks and months are counted in
-- Africa/Cairo by the reports, never here.
-- =============================================================================

-- Exclusion constraints below combine "same user" (=) with "overlapping time range" (&&).
create extension if not exists btree_gist with schema extensions;

-- Internal helpers live in `private`, which PostgREST does not expose.
create schema if not exists private;
revoke all on schema private from public;

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.app_role as enum ('employee', 'manager', 'admin');

-- pending   = recorded by the employee, not reviewed yet
-- corrected = times changed by a manager/admin, with a mandatory note
-- approved  = signed off by a manager/admin (a corrected entry can be approved afterwards)
create type public.entry_status as enum ('pending', 'approved', 'corrected');

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------
create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles (extends auth.users)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id                   uuid primary key references auth.users (id) on delete cascade,
  name                 text not null check (char_length(btrim(name)) between 1 and 100),
  role                 public.app_role not null default 'employee',
  weekly_target_hours  numeric(4, 1) not null default 40 check (weekly_target_hours between 0 and 80),
  -- Storage object path in the private `avatars` bucket: "<user_id>/avatar.<ext>".
  avatar_path          text check (avatar_path ~ ('^' || id::text || '/avatar\.(jpg|png|webp)$')),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- break_rules: "after min_work_minutes of work, at least required_break_minutes of break".
-- When several rules exist, the one with the highest min_work_minutes that the worked
-- time reaches applies.
-- ---------------------------------------------------------------------------
create table public.break_rules (
  id                      uuid primary key default gen_random_uuid(),
  min_work_minutes        integer not null unique check (min_work_minutes between 1 and 1440),
  required_break_minutes  integer not null check (required_break_minutes between 1 and 240),
  created_at              timestamptz not null default now()
);

-- Reference data, not demo data: the app needs at least one rule to show.
insert into public.break_rules (min_work_minutes, required_break_minutes) values (360, 30);

-- ---------------------------------------------------------------------------
-- shifts: planned working time. Cancelled shifts are kept (cancelled_at), not deleted.
-- ---------------------------------------------------------------------------
create table public.shifts (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles (id) on delete cascade,
  planned_start  timestamptz not null,
  planned_end    timestamptz not null,
  location       text not null check (char_length(btrim(location)) between 1 and 120),
  cancelled_at   timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint shifts_time_order check (planned_end > planned_start),
  constraint shifts_max_length check (planned_end - planned_start <= interval '16 hours'),
  -- One person can't be planned in two places at once.
  constraint shifts_no_overlap exclude using gist (
    user_id with =,
    tstzrange(planned_start, planned_end) with &&
  ) where (cancelled_at is null)
);

create index shifts_user_start_idx on public.shifts (user_id, planned_start);
create index shifts_start_idx on public.shifts (planned_start);

create trigger shifts_set_updated_at
  before update on public.shifts
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- time_entries: one clock-in/clock-out pair. Written only by the functions in
-- *_clock_functions.sql, which take the time from the database clock.
-- ---------------------------------------------------------------------------
create table public.time_entries (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references public.profiles (id) on delete cascade,
  shift_id         uuid references public.shifts (id) on delete set null,
  clock_in         timestamptz not null,
  clock_out        timestamptz,
  status           public.entry_status not null default 'pending',
  corrected_by     uuid references public.profiles (id) on delete set null,
  corrected_at     timestamptz,
  correction_note  text,
  approved_by      uuid references public.profiles (id) on delete set null,
  approved_at      timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint time_entries_time_order check (clock_out is null or clock_out > clock_in),
  constraint time_entries_max_length check (clock_out is null or clock_out - clock_in <= interval '24 hours'),
  -- Only a finished entry can be reviewed.
  constraint time_entries_reviewed_when_closed check (status = 'pending' or clock_out is not null),
  -- A correction always says who made it and why.
  constraint time_entries_correction_complete check (
    (corrected_by is null and corrected_at is null and correction_note is null)
    or (corrected_at is not null and char_length(btrim(correction_note)) between 1 and 500)
  ),
  constraint time_entries_corrected_status check (status <> 'corrected' or corrected_at is not null),
  constraint time_entries_approved_status check ((status = 'approved') = (approved_at is not null)),
  -- A person can't be at work twice at the same time (also guards manager corrections).
  constraint time_entries_no_overlap exclude using gist (
    user_id with =,
    tstzrange(clock_in, clock_out) with &&
  )
);

-- At most ONE open entry per user: a double tap or two racing requests can't clock in twice.
create unique index time_entries_one_open_per_user on public.time_entries (user_id) where clock_out is null;

create index time_entries_user_clock_in_idx on public.time_entries (user_id, clock_in desc);
create index time_entries_clock_in_idx on public.time_entries (clock_in desc);
create index time_entries_shift_id_idx on public.time_entries (shift_id);
create index time_entries_status_idx on public.time_entries (status);

create trigger time_entries_set_updated_at
  before update on public.time_entries
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- breaks: pauses inside a time entry.
-- ---------------------------------------------------------------------------
create table public.breaks (
  id             uuid primary key default gen_random_uuid(),
  time_entry_id  uuid not null references public.time_entries (id) on delete cascade,
  start_at       timestamptz not null,
  end_at         timestamptz,
  constraint breaks_time_order check (end_at is null or end_at > start_at),
  constraint breaks_no_overlap exclude using gist (
    time_entry_id with =,
    tstzrange(start_at, end_at) with &&
  )
);

-- At most ONE running break per entry.
create unique index breaks_one_running_per_entry on public.breaks (time_entry_id) where end_at is null;
create index breaks_time_entry_id_idx on public.breaks (time_entry_id);
