-- =============================================================================
-- Live "who is clocked in" board: the dashboard listens for changes to time entries and breaks
-- through Supabase Realtime, so clock-ins, breaks and clock-outs show up without a refresh.
--
-- Realtime sends a change only to subscribers whose RLS select policy allows the row: managers and
-- admins get everyone's changes, an employee would only ever get their own. The change itself is
-- just a signal; the dashboard reloads the data through the API, which checks the role as before.
-- =============================================================================

alter publication supabase_realtime add table public.time_entries, public.breaks;
