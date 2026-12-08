create schema if not exists petcare_private;
revoke all on schema petcare_private from public, anon, authenticated;

create table petcare_private.settings (
  singleton boolean primary key default true check (singleton),
  secret_hash bytea not null
);

create table petcare_private.workspaces (
  id uuid primary key,
  revision integer not null default 0,
  state jsonb not null,
  updated_at timestamptz not null default now()
);

create table petcare_private.model_usage (
  day date primary key,
  calls integer not null check (calls between 1 and 100)
);

alter table petcare_private.settings enable row level security;
alter table petcare_private.workspaces enable row level security;
alter table petcare_private.model_usage enable row level security;

create function public.petcare_workspace(
  p_secret text, p_operation text, p_id uuid, p_revision integer default null, p_state jsonb default null
) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  workspace petcare_private.workspaces%rowtype;
begin
  if length(p_secret) is distinct from 64 or not exists (
    select 1 from petcare_private.settings
    where singleton and secret_hash = pg_catalog.sha256(pg_catalog.convert_to(p_secret, 'UTF8'))
  ) then
    raise exception 'Unauthorized' using errcode = '42501';
  end if;

  case p_operation
    when 'read' then
      select * into workspace from petcare_private.workspaces where id = p_id;
    when 'create' then
      delete from petcare_private.workspaces where updated_at < now() - interval '30 days';
      insert into petcare_private.workspaces(id, state)
        values (p_id, p_state) returning * into workspace;
    when 'update' then
      update petcare_private.workspaces
        set state = p_state, revision = revision + 1, updated_at = now()
        where id = p_id and revision = p_revision
        returning * into workspace;
      if not found then
        raise exception 'Workspace revision changed' using errcode = '40001';
      end if;
    when 'model' then
      insert into petcare_private.model_usage (day, calls)
        values (current_date, 1)
        on conflict (day) do update set calls = model_usage.calls + 1
          where model_usage.calls < 100;
      return pg_catalog.jsonb_build_object('allowed', found);
    else
      raise exception 'Unknown operation' using errcode = '22023';
  end case;

  if workspace.id is null then return null; end if;
  return pg_catalog.jsonb_build_object('revision', workspace.revision, 'state', workspace.state);
end;
$$;

revoke all on function public.petcare_workspace(text, text, uuid, integer, jsonb) from public, authenticated;
grant execute on function public.petcare_workspace(text, text, uuid, integer, jsonb) to anon;
notify pgrst, 'reload schema';
