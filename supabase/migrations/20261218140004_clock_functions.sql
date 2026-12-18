-- =============================================================================
-- Clock functions: the ONLY way time entries and breaks are written.
--
-- Each function runs as the signed-in user (auth.uid()) in one transaction and takes the time
-- from the database clock (clock_timestamp()), never from the phone. The API calls them with
-- the user's own JWT, so RLS and these checks apply even if the API had a bug.
--
-- Errors use custom SQLSTATE codes that the API maps to HTTP statuses:
--   TT401 not authenticated   TT403 not allowed   TT404 not found
--   TT409 conflict (state)    TT422 invalid input
--
-- Every function returns the entry as JSON with its breaks:
--   { ...time_entries row, "breaks": [ ...breaks rows, oldest first ] }
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Helpers (private: not callable through the API)
-- ---------------------------------------------------------------------------
create function private.require_uid()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = 'TT401';
  end if;
  return v_uid;
end;
$$;

create function private.require_manager_or_admin()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
begin
  if not public.is_manager_or_admin() then
    raise exception 'Only managers and admins can do this' using errcode = 'TT403';
  end if;
  return v_uid;
end;
$$;

create function private.entry_json(p_entry_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select to_jsonb(e) || jsonb_build_object(
    'breaks',
    coalesce(
      (select jsonb_agg(to_jsonb(b) order by b.start_at)
       from public.breaks b
       where b.time_entry_id = e.id),
      '[]'::jsonb
    )
  )
  from public.time_entries e
  where e.id = p_entry_id;
$$;

-- The planned shift a clock-in at p_at belongs to: a shift on the same Cairo calendar day,
-- or one whose window (from 3 hours before its start until its end) contains p_at, which
-- covers night shifts that cross midnight. The closest planned start wins.
create function private.shift_for_clock_in(p_user_id uuid, p_at timestamptz)
returns uuid
language sql
stable
set search_path = ''
as $$
  select s.id
  from public.shifts s
  where s.user_id = p_user_id
    and s.cancelled_at is null
    and (
      (s.planned_start at time zone 'Africa/Cairo')::date = (p_at at time zone 'Africa/Cairo')::date
      or p_at between s.planned_start - interval '3 hours' and s.planned_end
    )
  order by abs(extract(epoch from s.planned_start - p_at))
  limit 1;
$$;

-- ---------------------------------------------------------------------------
-- clock_in: opens an entry for the signed-in user, linked to today's shift if there is one.
-- ---------------------------------------------------------------------------
create function public.clock_in()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := private.require_uid();
  v_now  timestamptz := clock_timestamp();
  v_id   uuid;
begin
  insert into public.time_entries (user_id, shift_id, clock_in)
  values (v_uid, private.shift_for_clock_in(v_uid, v_now), v_now)
  returning id into v_id;

  return private.entry_json(v_id);
exception
  -- The partial unique index (one open entry per user) or the no-overlap constraint.
  when unique_violation or exclusion_violation then
    raise exception 'You are already clocked in' using errcode = 'TT409';
end;
$$;

-- ---------------------------------------------------------------------------
-- clock_out: closes the open entry and any running break at the same instant.
-- ---------------------------------------------------------------------------
create function public.clock_out()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := private.require_uid();
  v_now  timestamptz := clock_timestamp();
  v_id   uuid;
begin
  select e.id into v_id
  from public.time_entries e
  where e.user_id = v_uid
    and e.clock_out is null
  for update;

  if v_id is null then
    raise exception 'You are not clocked in' using errcode = 'TT409';
  end if;

  update public.breaks b
  set end_at = v_now
  where b.time_entry_id = v_id
    and b.end_at is null;

  update public.time_entries e
  set clock_out = v_now
  where e.id = v_id;

  return private.entry_json(v_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- start_break: starts a break on the signed-in user's open entry.
-- ---------------------------------------------------------------------------
create function public.start_break(p_entry_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := private.require_uid();
  v_now    timestamptz := clock_timestamp();
  v_entry  public.time_entries;
begin
  select * into v_entry
  from public.time_entries e
  where e.id = p_entry_id
    and e.user_id = v_uid
  for update;

  if not found then
    raise exception 'Time entry not found' using errcode = 'TT404';
  end if;
  if v_entry.clock_out is not null then
    raise exception 'This time entry is already closed' using errcode = 'TT409';
  end if;

  begin
    insert into public.breaks (time_entry_id, start_at) values (p_entry_id, v_now);
  exception
    when unique_violation or exclusion_violation then
      raise exception 'A break is already running' using errcode = 'TT409';
  end;

  return private.entry_json(p_entry_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- end_break: ends the signed-in user's running break.
-- ---------------------------------------------------------------------------
create function public.end_break(p_break_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid       uuid := private.require_uid();
  v_now       timestamptz := clock_timestamp();
  v_entry_id  uuid;
  v_end_at    timestamptz;
begin
  select b.time_entry_id, b.end_at into v_entry_id, v_end_at
  from public.breaks b
  join public.time_entries e on e.id = b.time_entry_id
  where b.id = p_break_id
    and e.user_id = v_uid
  for update of b;

  if v_entry_id is null then
    raise exception 'Break not found' using errcode = 'TT404';
  end if;
  if v_end_at is not null then
    raise exception 'This break has already ended' using errcode = 'TT409';
  end if;

  update public.breaks b set end_at = v_now where b.id = p_break_id;

  return private.entry_json(v_entry_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- correct_time_entry: a manager/admin sets the clock-in and clock-out times, with a note.
-- Also closes an entry someone forgot to clock out of. Breaks must fit inside the new times;
-- a running break ends at the new clock-out. A correction needs approving again.
-- ---------------------------------------------------------------------------
create function public.correct_time_entry(
  p_entry_id   uuid,
  p_clock_in   timestamptz,
  p_clock_out  timestamptz,
  p_note       text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := private.require_manager_or_admin();
  v_now    timestamptz := clock_timestamp();
  v_note   text := btrim(coalesce(p_note, ''));
  v_entry  public.time_entries;
begin
  if char_length(v_note) = 0 then
    raise exception 'A correction needs a note' using errcode = 'TT422';
  end if;
  if char_length(v_note) > 500 then
    raise exception 'The note can be at most 500 characters' using errcode = 'TT422';
  end if;
  if p_clock_in is null or p_clock_out is null or p_clock_out <= p_clock_in then
    raise exception 'Clock-out must be after clock-in' using errcode = 'TT422';
  end if;
  if p_clock_out > v_now then
    raise exception 'Clock-out can''t be in the future' using errcode = 'TT422';
  end if;
  if p_clock_out - p_clock_in > interval '24 hours' then
    raise exception 'An entry can be at most 24 hours long' using errcode = 'TT422';
  end if;

  select * into v_entry
  from public.time_entries e
  where e.id = p_entry_id
  for update;

  if not found then
    raise exception 'Time entry not found' using errcode = 'TT404';
  end if;
  if v_entry.user_id = v_uid then
    raise exception 'You can''t correct your own time entry' using errcode = 'TT403';
  end if;

  -- A running break ends at the new clock-out (if it started before it).
  update public.breaks b
  set end_at = p_clock_out
  where b.time_entry_id = p_entry_id
    and b.end_at is null
    and b.start_at < p_clock_out;

  if exists (
    select 1
    from public.breaks b
    where b.time_entry_id = p_entry_id
      and (b.start_at < p_clock_in or b.end_at is null or b.end_at > p_clock_out)
  ) then
    raise exception 'Some breaks fall outside the corrected times' using errcode = 'TT422';
  end if;

  begin
    update public.time_entries e
    set clock_in        = p_clock_in,
        clock_out       = p_clock_out,
        status          = 'corrected',
        corrected_by    = v_uid,
        corrected_at    = v_now,
        correction_note = v_note,
        approved_by     = null,
        approved_at     = null
    where e.id = p_entry_id;
  exception
    when exclusion_violation then
      raise exception 'The corrected times overlap another entry of this employee' using errcode = 'TT409';
  end;

  return private.entry_json(p_entry_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- approve_time_entry: a manager/admin signs off a finished entry. Approving twice is a no-op.
-- ---------------------------------------------------------------------------
create function public.approve_time_entry(p_entry_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := private.require_manager_or_admin();
  v_entry  public.time_entries;
begin
  select * into v_entry
  from public.time_entries e
  where e.id = p_entry_id
  for update;

  if not found then
    raise exception 'Time entry not found' using errcode = 'TT404';
  end if;
  if v_entry.user_id = v_uid then
    raise exception 'You can''t approve your own time entry' using errcode = 'TT403';
  end if;
  if v_entry.clock_out is null then
    raise exception 'The employee is still clocked in' using errcode = 'TT409';
  end if;

  if v_entry.status <> 'approved' then
    update public.time_entries e
    set status      = 'approved',
        approved_by = v_uid,
        approved_at = clock_timestamp()
    where e.id = p_entry_id;
  end if;

  return private.entry_json(p_entry_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- Who may call what
-- ---------------------------------------------------------------------------
revoke all on all functions in schema private from public, anon, authenticated, service_role;

revoke execute on function
  public.clock_in(),
  public.clock_out(),
  public.start_break(uuid),
  public.end_break(uuid),
  public.correct_time_entry(uuid, timestamptz, timestamptz, text),
  public.approve_time_entry(uuid)
from public, anon, service_role;

grant execute on function
  public.clock_in(),
  public.clock_out(),
  public.start_break(uuid),
  public.end_break(uuid),
  public.correct_time_entry(uuid, timestamptz, timestamptz, text),
  public.approve_time_entry(uuid)
to authenticated;
