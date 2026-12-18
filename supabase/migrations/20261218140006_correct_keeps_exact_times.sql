-- =============================================================================
-- correct_time_entry: keep a time the manager did not change exactly as stored.
--
-- Timestamps are stored to the microsecond, but the API sends them to the millisecond. A break
-- that ended at clock-out (someone clocked out during a break) ends a few microseconds after the
-- clock-out the dashboard sends back, so correcting only the clock-in was refused with
-- "Some breaks fall outside the corrected times". A time that matches the stored one to the
-- millisecond now counts as unchanged and keeps its stored value.
-- =============================================================================

create or replace function public.correct_time_entry(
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

  -- Unchanged times (equal to the millisecond the API shows) keep their stored microseconds.
  if date_trunc('milliseconds', v_entry.clock_in) = p_clock_in then
    p_clock_in := v_entry.clock_in;
  end if;
  if v_entry.clock_out is not null and date_trunc('milliseconds', v_entry.clock_out) = p_clock_out then
    p_clock_out := v_entry.clock_out;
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
