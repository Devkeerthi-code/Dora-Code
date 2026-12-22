-- Undo for every staff action. Each action runs as one transaction tagged with mp.action_id;
-- triggers copy every row it changes into change_log, and undo_action() puts those rows back.
create table change_log (
  id bigint generated always as identity primary key,
  action_id uuid not null,
  tbl text not null,
  op text not null check (op in ('INSERT','UPDATE','DELETE')),
  pk jsonb not null,
  old jsonb,
  new jsonb,
  at timestamptz not null default now()
);
create index change_log_action_idx on change_log(action_id, id);
alter table change_log enable row level security; -- staff-only, like audit_log
alter table audit_log add column if not exists action_id uuid default nullif(current_setting('mp.action_id', true), '')::uuid;
alter table audit_log add column if not exists access text default nullif(current_setting('mp.access', true), '');
alter table audit_log add column if not exists undone_by bigint references audit_log;
create index if not exists audit_log_action_idx on audit_log(action_id);

-- Trigger arguments are the table's primary-key columns.
create or replace function log_change() returns trigger language plpgsql as $$
declare a text := nullif(current_setting('mp.action_id', true), ''); r jsonb; k jsonb := '{}'; c text;
begin
  if a is null then return null; end if; -- only staff actions are recorded
  r := to_jsonb(case when tg_op = 'DELETE' then old else new end);
  foreach c in array tg_argv loop k := k || jsonb_build_object(c, r->c); end loop;
  insert into change_log(action_id, tbl, op, pk, old, new)
    values (a::uuid, tg_table_name, tg_op, k, case when tg_op <> 'INSERT' then to_jsonb(old) end, case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return null;
end $$;

do $$
declare t record;
begin
  for t in select * from (values
    ('users','id'), ('credentials','user_id'), ('files','id'), ('tasks','id'), ('task_private','task_id'), ('twists','id'),
    ('submissions','id'), ('gradings','submission_id'), ('point_ledger','id'), ('announcements','id'), ('timeline_items','id'),
    ('help_tickets','id'), ('badges','key'), ('user_badges','user_id,badge_key'), ('finale_unlocks','user_id,step'),
    ('site_settings','key'), ('content_blocks','key'), ('site_versions','id'), ('certificates','user_id')) v(name, pk)
  loop
    execute format('drop trigger if exists log_change on %I', t.name);
    execute format('create trigger log_change after insert or update or delete on %I for each row execute function log_change(%s)',
      t.name, (select string_agg(quote_literal(x), ',') from unnest(string_to_array(t.pk, ',')) x));
  end loop;
end $$;

-- "t.a = r.a and t.b = r.b" for a primary key stored as jsonb.
create or replace function pk_match(k jsonb) returns text language sql immutable as $$
  select string_agg(format('t.%I = r.%I', c, c), ' and ') from jsonb_object_keys(k) c
$$;
create or replace function row_now(tbl text, k jsonb) returns jsonb language plpgsql as $$
declare v jsonb;
begin
  execute format('select to_jsonb(t) from %I t, jsonb_populate_record(null::%I, $1) r where %s', tbl, tbl, pk_match(k)) into v using k;
  return v;
end $$;

-- Puts back every row the action changed. Refuses, changing nothing, if any of those rows changed again since.
-- Returns the rows it restored.
create or replace function undo_action(a uuid) returns setof change_log language plpgsql as $$
declare c record; late text; cols text; pending jsonb[] := '{}'; tries int := 0; left_ jsonb[]; p jsonb;
begin
  perform pg_advisory_xact_lock(hashtext('undo:' || a));
  if not exists (select 1 from change_log where action_id = a) then raise exception 'mp:nothing' using errcode = 'P0001'; end if;
  -- Each row must still look exactly as this action left it. Points and badges are worked out again afterwards, so they don't block.
  select string_agg(distinct l.tbl, ', ') into late from (
    select distinct on (tbl, pk) tbl, pk, new from change_log where action_id = a order by tbl, pk, id desc) l
    where l.tbl not in ('point_ledger','user_badges','submissions') and row_now(l.tbl, l.pk) is distinct from l.new;
  if late is not null then raise exception 'mp:changed:%', late using errcode = 'P0001'; end if;
  -- shortcut: removing a student or mission that has student work would delete that work, so it is refused outright.
  if exists (select 1 from change_log l where action_id = a and op = 'INSERT' and (
      (tbl = 'users' and exists (select 1 from submissions s where s.user_id = (l.pk->>'id')::uuid)) or
      (tbl = 'tasks' and exists (select 1 from submissions s where s.task_id = (l.pk->>'id')::uuid)))) then
    raise exception 'mp:haswork' using errcode = 'P0001';
  end if;
  for c in select * from change_log where action_id = a order by id desc loop
    if c.op = 'INSERT' then
      execute format('delete from %I t using jsonb_populate_record(null::%I, $1) r where %s', c.tbl, c.tbl, pk_match(c.pk)) using c.pk;
    elsif c.op = 'UPDATE' then
      select string_agg(format('%I', k), ', ') into cols from jsonb_object_keys(c.old) k
        where k in (select column_name from information_schema.columns where table_schema = 'public' and table_name = c.tbl and is_generated = 'NEVER' and identity_generation is null);
      execute format('update %I t set (%s) = (select %s from jsonb_populate_record(null::%I, $1) x) from jsonb_populate_record(null::%I, $2) r where %s',
        c.tbl, cols, cols, c.tbl, c.tbl, pk_match(c.pk)) using c.old, c.pk;
    else
      pending := pending || jsonb_build_object('tbl', c.tbl, 'row', c.old);
    end if;
    return next c;
  end loop;
  -- Deleted rows go back parents first; a child that fails waits for its parent and tries again.
  while array_length(pending, 1) > 0 loop
    left_ := '{}'; tries := tries + 1;
    foreach p in array pending loop
      begin
        execute format('insert into %I overriding system value select * from jsonb_populate_record(null::%I, $1) on conflict do nothing', p->>'tbl', p->>'tbl') using p->'row';
      exception when foreign_key_violation then left_ := left_ || p;
      end;
    end loop;
    if array_length(left_, 1) = array_length(pending, 1) or tries > 20 then raise exception 'mp:stuck' using errcode = 'P0001'; end if;
    pending := left_;
  end loop;
end $$;
revoke execute on function undo_action(uuid) from public;
