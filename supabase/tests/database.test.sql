-- =============================================================================
-- Database tests (pgTAP). Run with: npx supabase test db
-- Everything happens in one transaction that is rolled back, so nothing is left behind.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;

-- Test accounts all have ids starting with 00000000-0000-4000-8000-, so the checks below
-- ignore any demo data already in the database.
create function pg_temp.is_test_user(p_id uuid) returns boolean language sql immutable
  as $f$ select p_id::text like '00000000-0000-4000-8000-%' $f$;

select plan(46);

-- ---------------------------------------------------------------------------
-- Fixtures (as postgres)
--   A  admin      M  manager      E1, E2  employees
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('00000000-0000-4000-8000-00000000000a', 'test-admin@test.local', 'authenticated', 'authenticated', '{"name":"Test Admin"}'),
  ('00000000-0000-4000-8000-00000000000b', 'test-manager@test.local', 'authenticated', 'authenticated', '{"name":"Test Manager"}'),
  ('00000000-0000-4000-8000-000000000001', 'test-emp1@test.local', 'authenticated', 'authenticated', '{"name":"Employee One"}'),
  -- tries to make itself admin through sign-up metadata
  ('00000000-0000-4000-8000-000000000002', 'test-emp2@test.local', 'authenticated', 'authenticated', '{"name":"Employee Two","role":"admin"}');

update public.profiles set role = 'admin'   where id = '00000000-0000-4000-8000-00000000000a';
update public.profiles set role = 'manager' where id = '00000000-0000-4000-8000-00000000000b';

-- E1 has a shift right now; it should be linked on clock-in.
insert into public.shifts (id, user_id, planned_start, planned_end, location) values
  ('20000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001',
   now() - interval '1 hour', now() + interval '7 hours', 'Test Branch');

-- E2: a finished entry two days ago, and an open entry since an hour ago.
-- M: a finished entry of their own.
insert into public.time_entries (id, user_id, clock_in, clock_out) values
  ('30000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002',
   now() - interval '2 days', now() - interval '2 days' + interval '8 hours'),
  ('30000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000002',
   now() - interval '1 hour', null),
  ('30000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-00000000000b',
   now() - interval '1 day', now() - interval '1 day' + interval '8 hours');

-- E2: clocked out during a break three days ago, so the break ends at the clock-out instant.
-- The times carry microseconds, which the API rounds to milliseconds.
insert into public.time_entries (id, user_id, clock_in, clock_out) values
  ('30000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000002',
   date_trunc('second', now()) - interval '3 days' + interval '0.123456 seconds',
   date_trunc('second', now()) - interval '3 days' + interval '8 hours 0.347812 seconds');
insert into public.breaks (time_entry_id, start_at, end_at)
select id, clock_out - interval '20 minutes', clock_out
from public.time_entries where id = '30000000-0000-4000-8000-000000000003';

-- ---------------------------------------------------------------------------
-- Sign-up, token hook, reference data, buckets
-- ---------------------------------------------------------------------------
select is(
  (select role::text from public.profiles where id = '00000000-0000-4000-8000-000000000002'),
  'employee',
  'sign-up metadata cannot make a user admin'
);
select is(
  (select name from public.profiles where id = '00000000-0000-4000-8000-000000000001'),
  'Employee One',
  'profile name comes from sign-up metadata'
);
select is(
  public.custom_access_token_hook(
    '{"user_id":"00000000-0000-4000-8000-00000000000b","claims":{"sub":"x"}}'::jsonb
  ) #>> '{claims,user_role}',
  'manager',
  'token hook adds user_role = manager'
);
select is(
  public.custom_access_token_hook(
    '{"user_id":"00000000-0000-4000-8000-000000000001","claims":{"sub":"x"}}'::jsonb
  ) #>> '{claims,user_role}',
  'employee',
  'token hook adds user_role = employee'
);
select results_eq(
  'select min_work_minutes, required_break_minutes from public.break_rules',
  $$values (360, 30)$$,
  'break rule 6 h → 30 min is seeded'
);
select is(
  (select bool_or(public) from storage.buckets where id in ('avatars', 'exports')),
  false,
  'avatars and exports buckets are private'
);

-- ---------------------------------------------------------------------------
-- As anon: nothing
-- ---------------------------------------------------------------------------
set local role anon;
select throws_ok('select * from public.time_entries', '42501', null, 'anon cannot read time entries');
select throws_ok('select public.clock_in()', '42501', null, 'anon cannot clock in');
reset role;

-- ---------------------------------------------------------------------------
-- As employee E1
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;

select throws_ok(
  $$insert into public.time_entries (user_id, clock_in) values ('00000000-0000-4000-8000-000000000001', now() - interval '9 hours')$$,
  '42501', null,
  'employees cannot write time entries directly'
);
select throws_ok(
  $$update public.time_entries set clock_in = clock_in - interval '1 hour'$$,
  '42501', null,
  'employees cannot change time entries directly'
);
select throws_ok(
  $$update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-000000000001'$$,
  '42501', null,
  'employees cannot change their own role'
);
select lives_ok(
  $$update public.profiles set name = 'Employee 1' where id = '00000000-0000-4000-8000-000000000001'$$,
  'employees can change their own name'
);
select is((select count(*)::int from public.profiles), 1, 'employees see only their own profile');
select is((select count(*)::int from public.time_entries), 0, 'employees see no one else''s entries');
select throws_ok(
  $$insert into public.shifts (user_id, planned_start, planned_end, location)
    values ('00000000-0000-4000-8000-000000000001', now() + interval '1 day', now() + interval '1 day 8 hours', 'Home')$$,
  '42501', null,
  'employees cannot plan shifts'
);

select is(
  public.clock_in() ->> 'shift_id',
  '20000000-0000-4000-8000-000000000001',
  'clock-in links today''s planned shift'
);
select throws_ok('select public.clock_in()', 'TT409', 'You are already clocked in', 'a second clock-in is refused');
select lives_ok(
  $$select public.start_break((select id from public.time_entries where clock_out is null))$$,
  'an employee can start a break on their open entry'
);
select throws_ok(
  $$select public.start_break((select id from public.time_entries where clock_out is null))$$,
  'TT409', 'A break is already running',
  'a second running break is refused'
);
select throws_ok(
  $$select public.start_break('30000000-0000-4000-8000-000000000002')$$,
  'TT404', null,
  'an employee cannot start a break on someone else''s entry'
);
select throws_ok(
  $$select public.correct_time_entry('30000000-0000-4000-8000-000000000001', now() - interval '2 days', now() - interval '1 day', 'x')$$,
  'TT403', null,
  'employees cannot correct entries'
);
select throws_ok(
  $$select public.approve_time_entry('30000000-0000-4000-8000-000000000001')$$,
  'TT403', null,
  'employees cannot approve entries'
);

select lives_ok('select public.clock_out()', 'an employee can clock out');
select is(
  (select count(*)::int from public.breaks where end_at is null),
  0,
  'clock-out ends the running break'
);
select is(
  (select count(*)::int from public.time_entries where clock_out is null),
  0,
  'clock-out closes the open entry'
);
select is(
  (select bool_and(b.end_at = e.clock_out) from public.breaks b join public.time_entries e on e.id = b.time_entry_id),
  true,
  'the break and the entry end at the same instant'
);
select throws_ok('select public.clock_out()', 'TT409', 'You are not clocked in', 'clocking out twice is refused');
select throws_ok(
  $$select public.end_break((select id from public.breaks limit 1))$$,
  'TT409', 'This break has already ended',
  'an ended break cannot be ended again'
);

reset role;

-- ---------------------------------------------------------------------------
-- As manager M
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000b","role":"authenticated"}', true);
set local role authenticated;

select is((select count(*)::int from public.profiles where pg_temp.is_test_user(id)), 4, 'managers see every profile');
select is((select count(*)::int from public.time_entries where pg_temp.is_test_user(user_id)), 5, 'managers see every entry');

select throws_ok(
  $$select public.correct_time_entry('30000000-0000-4000-8000-000000000001', now() - interval '2 days', now() - interval '47 hours', '   ')$$,
  'TT422', 'A correction needs a note',
  'a correction without a note is refused'
);
select throws_ok(
  $$select public.correct_time_entry('30000000-0000-4000-8000-000000000001', now() - interval '1 hour', now() + interval '1 hour', 'Fix')$$,
  'TT422', null,
  'a clock-out in the future is refused'
);
select throws_ok(
  $$select public.correct_time_entry('30000000-0000-4000-8000-000000000001', now() - interval '3 hours', now() - interval '30 minutes', 'Fix')$$,
  'TT409', null,
  'a correction that overlaps another entry of the employee is refused'
);
select throws_ok(
  $$select public.correct_time_entry(
      (select b.time_entry_id from public.breaks b join public.time_entries e on e.id = b.time_entry_id
       where e.user_id = '00000000-0000-4000-8000-000000000001'),
      (select b.start_at + interval '1 millisecond' from public.breaks b join public.time_entries e on e.id = b.time_entry_id
       where e.user_id = '00000000-0000-4000-8000-000000000001'),
      clock_timestamp(),
      'Fix')$$,
  'TT422', 'Some breaks fall outside the corrected times',
  'a correction that leaves a break outside the entry is refused'
);
select is(
  public.correct_time_entry(
    '30000000-0000-4000-8000-000000000001',
    now() - interval '2 days' + interval '15 minutes',
    now() - interval '2 days' + interval '8 hours',
    'Arrived late, confirmed with the shift lead'
  ) ->> 'status',
  'corrected',
  'a manager can correct an entry with a note'
);
select is(
  public.correct_time_entry(
    '30000000-0000-4000-8000-000000000003',
    (select clock_in - interval '10 minutes' from public.time_entries where id = '30000000-0000-4000-8000-000000000003'),
    (select date_trunc('milliseconds', clock_out) from public.time_entries where id = '30000000-0000-4000-8000-000000000003'),
    'Started earlier'
  ) ->> 'status',
  'corrected',
  'an unchanged clock-out sent to the millisecond still covers a break that ended at clock-out'
);
select is(
  (select extract(microseconds from clock_out)::int % 1000 from public.time_entries where id = '30000000-0000-4000-8000-000000000003'),
  812,
  'an unchanged clock-out keeps its stored microseconds'
);
select is(
  (select corrected_by::text from public.time_entries where id = '30000000-0000-4000-8000-000000000001'),
  '00000000-0000-4000-8000-00000000000b',
  'the correction records who made it'
);
select is(
  public.approve_time_entry('30000000-0000-4000-8000-000000000001') ->> 'status',
  'approved',
  'a manager can approve an entry'
);
select throws_ok(
  $$select public.approve_time_entry('30000000-0000-4000-8000-000000000002')$$,
  'TT409', 'The employee is still clocked in',
  'an open entry cannot be approved'
);
select throws_ok(
  $$select public.approve_time_entry('30000000-0000-4000-8000-00000000000b')$$,
  'TT403', null,
  'managers cannot approve their own entries'
);
select throws_ok(
  $$select public.correct_time_entry('30000000-0000-4000-8000-00000000000b', now() - interval '1 day', now() - interval '20 hours', 'Fix')$$,
  'TT403', null,
  'managers cannot correct their own entries'
);
select lives_ok(
  $$insert into public.shifts (user_id, planned_start, planned_end, location)
    values ('00000000-0000-4000-8000-000000000002', now() + interval '1 day', now() + interval '1 day 8 hours', 'Test Branch')$$,
  'managers can plan shifts'
);
select throws_ok(
  $$insert into public.shifts (user_id, planned_start, planned_end, location)
    values ('00000000-0000-4000-8000-000000000002', now() + interval '1 day 4 hours', now() + interval '1 day 10 hours', 'Other Branch')$$,
  '23P01', null,
  'overlapping shifts for one person are refused'
);

reset role;

-- ---------------------------------------------------------------------------
-- Realtime: the live board listens to these tables
-- ---------------------------------------------------------------------------
select ok(
  exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'time_entries'),
  'time entries are published to Realtime'
);
select ok(
  exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'breaks'),
  'breaks are published to Realtime'
);

select * from finish();
rollback;
