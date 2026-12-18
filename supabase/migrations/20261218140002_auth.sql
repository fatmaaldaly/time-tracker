-- =============================================================================
-- Auth: profile creation on sign-up, role claim in the JWT, is_manager_or_admin() helper
-- =============================================================================

-- Every new auth user gets a profile. The role is ALWAYS 'employee' here:
-- sign-up metadata is user-controlled, so it is only trusted for the display name.
-- Managers and admins are promoted by the seed script (or a database operator), never by the client.
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, name)
  values (
    new.id,
    left(
      coalesce(
        nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
        split_part(new.email, '@', 1)
      ),
      100
    )
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------------
-- Custom access token hook: adds `user_role` ('employee' | 'manager' | 'admin') to every JWT.
-- Fastify checks this claim; RLS checks the profiles table via is_manager_or_admin().
-- ---------------------------------------------------------------------------
create function public.custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_claims jsonb := event -> 'claims';
  v_role   public.app_role;
begin
  select p.role into v_role
  from public.profiles p
  where p.id = (event ->> 'user_id')::uuid;

  v_claims := jsonb_set(
    v_claims,
    '{user_role}',
    coalesce(to_jsonb(v_role), 'null'::jsonb)
  );

  return jsonb_set(event, '{claims}', v_claims);
end;
$$;

grant usage on schema public to supabase_auth_admin;
grant execute on function public.custom_access_token_hook(jsonb) to supabase_auth_admin;
revoke execute on function public.custom_access_token_hook(jsonb) from public, anon, authenticated;

grant select on table public.profiles to supabase_auth_admin;

-- ---------------------------------------------------------------------------
-- is_manager_or_admin(): reads the CURRENT role from profiles rather than the token, so a
-- demoted manager loses database access at once instead of keeping it until the token expires.
-- ---------------------------------------------------------------------------
create function public.is_manager_or_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.role in ('manager', 'admin')
  );
$$;

revoke execute on function public.is_manager_or_admin() from public, anon;
grant execute on function public.is_manager_or_admin() to authenticated, service_role;
