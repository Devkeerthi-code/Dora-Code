-- A grading job remembers the staff action that asked for it, so the AI's grade is undone together with that button.
alter table grading_jobs add column if not exists action_id uuid default nullif(current_setting('mp.action_id', true), '')::uuid;
drop trigger if exists log_change on grading_jobs;
create trigger log_change after insert or update or delete on grading_jobs for each row execute function log_change('submission_id');
-- Queue bookkeeping changes all the time, so like points it never blocks an undo.
create or replace function undo_blockers(a uuid) returns text language sql as $$
  select string_agg(distinct l.tbl, ', ') from (
    select distinct on (tbl, pk) tbl, pk, new from change_log where action_id = a order by tbl, pk, id desc) l
  where l.tbl not in ('point_ledger','user_badges','submissions','grading_jobs') and row_now(l.tbl, l.pk) is distinct from l.new
$$;

create or replace function undo_action(a uuid) returns setof change_log language plpgsql as $$
declare c record; late text; cols text; pending jsonb[] := '{}'; tries int := 0; left_ jsonb[]; p jsonb;
begin
  perform pg_advisory_xact_lock(hashtext('undo:' || a));
  if not exists (select 1 from change_log where action_id = a) then raise exception 'mp:nothing' using errcode = 'P0001'; end if;
  -- Each row must still look exactly as this action left it. Points and badges are worked out again afterwards, so they don't block.
  late := undo_blockers(a);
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
