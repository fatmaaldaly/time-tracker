-- =============================================================================
-- Demo seed data
--
-- Run with `npm run seed` in /backend, which first creates these auth accounts
-- and then runs this file:
--   admin@example.com     Nadia Kamal     admin      (test admin)
--   manager@example.com   Karim Mansour   manager    (test manager)
--   employee@example.com  Omar Farouk     employee   (test employee) 09:00–17:00
--   mona@example.com      Mona Adel       employee   08:00–16:00
--   youssef@example.com   Youssef Samir   employee   10:00–18:00, often late
--   salma@example.com     Salma Fathy     employee   09:00–15:00, part-time
--   hassan@example.com    Hassan Ibrahim  employee   14:00–22:00, often stays late
--
-- Creates shifts from 14 days ago to 7 days ahead on working days (Sunday–Thursday,
-- plus today whatever the day is, so the demo always has a shift), and time entries
-- with breaks for every past shift. The data includes late arrivals, overtime, short
-- breaks, one absence, corrected and approved entries, and one cancelled future shift.
-- Today: the other employees are clocked in if their shift has started (Youssef late);
-- Omar is not, so the demo can clock him in.
--
-- Times vary per person and day, but the same date always gives the same data.
-- Safe to re-run: it replaces the shifts and entries of these accounts.
-- =============================================================================

do $$
declare
  c_tz          constant text := 'Africa/Cairo';
  c_notes       constant text[] := array[
    'Forgot to clock out; end time confirmed with the shift lead.',
    'Clocked in late because the phone had no signal; arrival confirmed at the gate.',
    'Covered a delivery after closing; overtime approved by the branch manager.',
    'Clock-in tapped twice by mistake; kept the first time.'
  ];
  v_now         timestamptz := now();
  v_today       date := (now() at time zone c_tz)::date;
  v_manager     uuid;
  v_absent_day  date;
  v_cancel_day  date;
  r             record;
  v_start       timestamptz;
  v_end         timestamptz;
  v_shift       uuid;
  v_entry       uuid;
  v_h           bigint;
  v_in          timestamptz;
  v_out         timestamptz;
  v_break_at    timestamptz;
  v_break_end   timestamptz;
begin
  -- Accounts --------------------------------------------------------------------
  if (
    select count(*) from auth.users
    where email in ('admin@example.com', 'manager@example.com', 'employee@example.com', 'mona@example.com',
                    'youssef@example.com', 'salma@example.com', 'hassan@example.com')
  ) < 7 then
    raise exception 'Seed accounts are missing. Run `npm run seed` in /backend, which creates them first.';
  end if;

  update public.profiles p
  set name = c.name, role = c.role::public.app_role, weekly_target_hours = c.target
  from (values
    ('admin@example.com',    'Nadia Kamal',    'admin',    40.0),
    ('manager@example.com',  'Karim Mansour',  'manager',  40.0),
    ('employee@example.com', 'Omar Farouk',    'employee', 37.5),
    ('mona@example.com',     'Mona Adel',      'employee', 37.5),
    ('youssef@example.com',  'Youssef Samir',  'employee', 37.5),
    ('salma@example.com',    'Salma Fathy',    'employee', 28.0),
    ('hassan@example.com',   'Hassan Ibrahim', 'employee', 37.5)
  ) as c(email, name, role, target)
  join auth.users u on u.email = c.email
  where p.id = u.id;

  select id into v_manager from auth.users where email = 'manager@example.com';

  -- Start over for the demo accounts (entries cascade to breaks).
  delete from public.time_entries e using auth.users u where e.user_id = u.id and u.email like '%@example.com';
  delete from public.shifts s using auth.users u where s.user_id = u.id and u.email like '%@example.com';

  -- Mona's absence: the last working day at least 8 days ago.
  select max(d)::date into v_absent_day
  from generate_series(v_today - 14, v_today - 8, interval '1 day') d
  where extract(dow from d) between 0 and 4;

  -- Omar's cancelled shift: the first working day at least 2 days ahead.
  select min(d)::date into v_cancel_day
  from generate_series(v_today + 2, v_today + 7, interval '1 day') d
  where extract(dow from d) between 0 and 4;

  -- Shifts and entries --------------------------------------------------------------
  for r in
    select u.id as user_id, c.email, c.start_time, c.hours, c.location, c.late_prone, c.overtime_prone,
           d::date as day
    from (values
      ('employee@example.com', time '09:00', 8, 'Nasr City HQ',     false, false),
      ('mona@example.com',     time '08:00', 8, 'Maadi Branch',     false, false),
      ('youssef@example.com',  time '10:00', 8, 'New Cairo Branch', true,  false),
      ('salma@example.com',    time '09:00', 6, 'Nasr City HQ',     false, false),
      ('hassan@example.com',   time '14:00', 8, 'Zamalek Branch',   false, true)
    ) as c(email, start_time, hours, location, late_prone, overtime_prone)
    join auth.users u on u.email = c.email
    cross join generate_series(v_today - 14, v_today + 7, interval '1 day') as d
    where extract(dow from d) between 0 and 4 or d::date = v_today
    order by d, c.email
  loop
    v_start := (r.day + r.start_time) at time zone c_tz;
    v_end   := v_start + make_interval(hours => r.hours);

    insert into public.shifts (user_id, planned_start, planned_end, location, created_at, updated_at)
    values (r.user_id, v_start, v_end, r.location, v_now - interval '15 days', v_now - interval '15 days')
    returning id into v_shift;

    if r.email = 'employee@example.com' and r.day = v_cancel_day then
      update public.shifts set cancelled_at = v_now - interval '1 day' where id = v_shift;
    end if;

    continue when r.day > v_today;
    continue when r.email = 'mona@example.com' and r.day = v_absent_day;
    continue when r.email = 'employee@example.com' and r.day = v_today;  -- the demo clocks in live

    -- Arrival: usually a few minutes early or on time; late now and then.
    v_h  := abs(hashtext(r.email || r.day::text)::bigint);
    v_in := v_start + make_interval(mins => (v_h % 9)::int - 6);
    if (r.late_prone and v_h % 3 = 0) or v_h % 11 = 0 then
      v_in := v_start + make_interval(mins => 8 + ((v_h / 3) % 30)::int);
    end if;

    -- Departure: around the planned end; overtime now and then.
    v_out := v_end + make_interval(mins => ((v_h / 7) % 11)::int - 3);
    if (r.overtime_prone and v_h % 2 = 0) or v_h % 9 = 1 then
      v_out := v_end + make_interval(mins => 30 + ((v_h / 13) % 91)::int);
    end if;

    if r.day = v_today then
      if r.email = 'youssef@example.com' then
        v_in := v_start + interval '17 minutes';  -- a late arrival today
      end if;
      continue when v_in >= v_now;                -- shift hasn't started yet
      if v_out > v_now then
        v_out := null;                            -- still at work
      end if;
    end if;

    insert into public.time_entries (user_id, shift_id, clock_in, clock_out, created_at, updated_at)
    values (r.user_id, v_shift, v_in, v_out, v_in, coalesce(v_out, v_in))
    returning id into v_entry;

    -- One break: about 30–45 minutes mid-shift (15 on part-time shifts), sometimes too short.
    if r.hours >= 7 then
      v_break_at  := v_start + interval '4 hours' + make_interval(mins => ((v_h / 5) % 30)::int);
      v_break_end := v_break_at + make_interval(mins => case when v_h % 10 = 3 then 15 else 30 + ((v_h / 11) % 16)::int end);
    else
      v_break_at  := v_start + interval '3 hours' + make_interval(mins => ((v_h / 5) % 20)::int);
      v_break_end := v_break_at + interval '15 minutes';
    end if;

    if v_break_at < coalesce(v_out, v_now) then
      insert into public.breaks (time_entry_id, start_at, end_at)
      values (v_entry, v_break_at, case when v_break_end < coalesce(v_out, v_now) then v_break_end end);
    end if;

    continue when v_out is null;

    -- Review: some entries were corrected; everything older than a week is approved.
    if v_h % 13 = 5 then
      update public.time_entries
      set status          = 'corrected',
          corrected_by    = v_manager,
          corrected_at    = least(v_out + interval '18 hours', v_now),
          correction_note = c_notes[1 + (v_h % array_length(c_notes, 1))::int]
      where id = v_entry;
    end if;

    if r.day < v_today - 7 then
      update public.time_entries
      set status      = 'approved',
          approved_by = v_manager,
          approved_at = least(v_out + interval '2 days', v_now)
      where id = v_entry;
    end if;
  end loop;

  raise notice 'Seeded % shifts (% cancelled) and % time entries (% open, % late, % corrected, % approved) for 5 employees.',
    (select count(*) from public.shifts),
    (select count(*) from public.shifts where cancelled_at is not null),
    (select count(*) from public.time_entries),
    (select count(*) from public.time_entries where clock_out is null),
    (select count(*) from public.time_entries e join public.shifts s on s.id = e.shift_id
     where e.clock_in > s.planned_start + interval '5 minutes'),
    (select count(*) from public.time_entries where corrected_at is not null),
    (select count(*) from public.time_entries where status = 'approved');
end;
$$;
