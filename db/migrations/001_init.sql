-- Magic Pocket schema. The browser never talks to Postgres: all access goes through the server.
-- Student reads additionally run under the restricted role mp_student with row level security.

create type user_role as enum ('student','operator','master');
create type task_status as enum ('draft','queued','live','closed','retracted');

create table users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(btrim(email))),
  role user_role not null default 'student',
  is_volunteer boolean not null default false,
  active boolean not null default true,
  name text not null default '',
  nickname text not null default '',
  usn text not null default '',
  phone text not null default '',
  course text not null default '',
  semester text not null default '',
  typed_email text not null default '',
  agent_used text not null default '',
  avatar text not null default 'gadget:bell',
  seat text not null default '',
  sheet_timestamp text not null default '',
  edited_fields text[] not null default '{}',
  profile_completed boolean not null default false,
  profile_completed_at timestamptz,
  must_change_password boolean not null default true,
  inactive_in_sheet boolean not null default false,
  created_at timestamptz not null default now()
);

-- Kept apart from users so a "select * from users" can never leak a hash.
create table credentials (
  user_id uuid primary key references users on delete cascade,
  password_hash text not null,
  updated_at timestamptz not null default now()
);
create table sessions (
  token_hash text primary key,
  user_id uuid not null references users on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index on sessions(user_id);
create table password_resets (
  token_hash text primary key,
  user_id uuid not null references users on delete cascade,
  expires_at timestamptz not null
);
create table rate_limits (
  key text primary key,
  window_start timestamptz not null default now(),
  hits int not null default 1
);

create table sync_runs (
  id bigint generated always as identity primary key,
  source text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  added int not null default 0,
  updated int not null default 0,
  skipped int not null default 0,
  error text
);

create table files (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references users on delete set null,
  kind text not null check (kind in ('submission','avatar','asset')),
  name text not null default '',
  mime text not null,
  bytes bytea not null,
  created_at timestamptz not null default now()
);
create index on files(owner_id);

create table tasks (
  id uuid primary key default gen_random_uuid(),
  mission_number int,
  title text not null,
  story text not null default '',
  instructions text not null default '',
  checklist jsonb not null default '[]',
  beginner_help jsonb not null default '[]',
  starter_prompt text not null default '',
  fields jsonb not null default '[]',
  image text not null default '',
  has_theme_wheel boolean not null default false,
  max_points int not null default 100 check (max_points between 0 and 10000),
  weights jsonb not null default '{"participation":20,"mission":50,"creativity":15,"speed":15}',
  floor_percent int not null default 60 check (floor_percent between 0 and 100),
  auto_approve boolean not null default true,
  status task_status not null default 'draft',
  queue_order int not null default 0,
  released_at timestamptz,
  duration_seconds int not null default 2700 check (duration_seconds > 0),
  paused_at timestamptz,
  paused_seconds int not null default 0,
  closed_at timestamptz,
  finalized_at timestamptz,
  created_at timestamptz not null default now()
);
create index on tasks(status);
-- Grading guidance: staff and the grader only.
create table task_private (
  task_id uuid primary key references tasks on delete cascade,
  rubric text not null default '',
  example_answer text not null default ''
);
create table twists (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references tasks on delete cascade,
  title text not null,
  body text not null default '',
  bonus_points int not null default 0 check (bonus_points between 0 and 10000),
  fired_at timestamptz
);
create index on twists(task_id);
create table twist_completions (
  twist_id uuid not null references twists on delete cascade,
  user_id uuid not null references users on delete cascade,
  note text not null default '',
  created_at timestamptz not null default now(),
  primary key (twist_id, user_id)
);
create table theme_spins (
  task_id uuid not null references tasks on delete cascade,
  user_id uuid not null references users on delete cascade,
  theme text not null,
  primary key (task_id, user_id)
);

create table submissions (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references tasks on delete cascade,
  user_id uuid not null references users on delete cascade,
  answers jsonb not null,
  version int not null default 1,
  first_submitted_at timestamptz not null default now(),
  submitted_at timestamptz not null default now(),
  status text not null default 'submitted' check (status in ('submitted','graded')),
  feedback text not null default '',
  points int,
  unique (task_id, user_id)
);
create index on submissions(user_id);

-- Staff-only grading detail. Students only ever see submissions.feedback / points.
create table gradings (
  submission_id uuid primary key references submissions on delete cascade,
  submission_version int not null,
  attempt numeric not null,
  creativity numeric not null,
  checklist jsonb not null default '[]',
  feedback text not null default '',
  notes text not null default '',
  flags text[] not null default '{}',
  graded_by text not null default 'ai',
  override_points int,
  approved_at timestamptz,
  approved_by uuid references users on delete set null,
  best_rank int check (best_rank between 1 and 3),
  created_at timestamptz not null default now()
);
create table grading_jobs (
  submission_id uuid primary key references submissions on delete cascade,
  status text not null default 'pending' check (status in ('pending','running','done','failed')),
  attempts int not null default 0,
  run_after timestamptz not null default now(),
  locked_until timestamptz,
  evidence jsonb not null default '{}',
  error text,
  updated_at timestamptz not null default now()
);
create index on grading_jobs(status, run_after);
create table ai_usage (
  id bigint generated always as identity primary key,
  purpose text not null check (purpose in ('grading','helper')),
  model text not null,
  input_tokens int not null default 0,
  output_tokens int not null default 0,
  cost_usd numeric not null default 0,
  ref uuid,
  created_at timestamptz not null default now()
);

-- Append-only. A student's total is always sum(points).
create table point_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references users on delete cascade,
  task_id uuid references tasks on delete set null,
  component text not null,
  points int not null,
  reason text not null,
  awarded_by text not null check (awarded_by in ('ai','operator','system')),
  actor_id uuid references users on delete set null,
  created_at timestamptz not null default now()
);
create index on point_ledger(user_id);
create index on point_ledger(task_id, user_id, component);

create table leaderboard_cache (
  user_id uuid primary key references users on delete cascade,
  rank int not null,
  points int not null,
  name text not null,
  nickname text not null,
  avatar text not null,
  course text not null,
  semester text not null,
  badges text[] not null default '{}'
);
create table leaderboard_state (
  id boolean primary key default true check (id),
  dirty boolean not null default true,
  refreshed_at timestamptz not null default '-infinity'
);
insert into leaderboard_state default values;

create table announcements (
  id uuid primary key default gen_random_uuid(),
  body text not null,
  pinned boolean not null default false,
  cleared_at timestamptz,
  created_by uuid references users on delete set null,
  created_at timestamptz not null default now()
);
create table timeline_items (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  detail text not null default '',
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status_override text check (status_override in ('done','live','upcoming')),
  task_id uuid references tasks on delete set null,
  check (ends_at >= starts_at)
);

create table helper_messages (
  id bigint generated always as identity primary key,
  user_id uuid not null references users on delete cascade,
  task_id uuid references tasks on delete cascade,
  role text not null check (role in ('user','assistant')),
  level text not null default 'steps',
  body text not null,
  created_at timestamptz not null default now()
);
create index on helper_messages(user_id, task_id, id);
create table help_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade,
  task_id uuid references tasks on delete set null,
  issue text not null,
  seat text not null,
  status text not null default 'waiting' check (status in ('waiting','claimed','resolved','cancelled')),
  claimed_by uuid references users on delete set null,
  tip text not null default '',
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  closed_at timestamptz
);
create unique index one_open_ticket on help_tickets(user_id) where status in ('waiting','claimed');
create index on help_tickets(status, created_at);

create table badges (
  key text primary key,
  name text not null,
  line text not null default '',
  how text not null default '',
  icon text not null default 'bell',
  image text not null default '',
  automatic boolean not null default false,
  sort int not null default 100
);
create table user_badges (
  user_id uuid not null references users on delete cascade,
  badge_key text not null references badges on delete cascade,
  variant text not null default '',
  reason text not null default '',
  awarded_by uuid references users on delete set null,
  seen boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (user_id, badge_key)
);

create table feedback_responses (
  user_id uuid primary key references users on delete cascade,
  answers jsonb not null,
  created_at timestamptz not null default now()
);
create table finale_unlocks (
  user_id uuid not null references users on delete cascade,
  step text not null check (step in ('feedback','card','certificate')),
  primary key (user_id, step)
);
create table result_cards (
  user_id uuid primary key references users on delete cascade,
  share_id text not null unique,
  viewed_at timestamptz,
  downloaded_at timestamptz
);
create table certificates (
  user_id uuid primary key references users on delete cascade,
  cert_id text not null unique,
  issued_at timestamptz not null default now(),
  viewed_at timestamptz,
  downloaded_at timestamptz
);

create table site_settings (key text primary key, value jsonb not null, updated_at timestamptz not null default now());
create table content_blocks (key text primary key, value text not null, updated_at timestamptz not null default now());
create table site_versions (
  id bigint generated always as identity primary key,
  label text not null,
  snapshot jsonb not null,
  created_by uuid references users on delete set null,
  created_at timestamptz not null default now()
);
create table audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references users on delete set null,
  actor_email text not null default 'system',
  action text not null,
  target text not null default '',
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);
create index on audit_log(created_at desc);

-- Phase 2
create table checkins (user_id uuid primary key references users on delete cascade, created_at timestamptz not null default now());
create table gallery_votes (
  voter_id uuid not null references users on delete cascade,
  submission_id uuid not null references submissions on delete cascade,
  created_at timestamptz not null default now(),
  primary key (voter_id, submission_id)
);

-- Functions -----------------------------------------------------------------

-- true = allowed
create function hit_rate_limit(p_key text, p_max int, p_window int) returns boolean language sql as $$
  insert into rate_limits as r (key) values (p_key)
  on conflict (key) do update set
    hits = case when r.window_start < now() - make_interval(secs => p_window) then 1 else r.hits + 1 end,
    window_start = case when r.window_start < now() - make_interval(secs => p_window) then now() else r.window_start end
  returning hits <= p_max
$$;

-- Moves each component to its target by appending the difference, so re-running is harmless and history is kept.
create function set_points(p_user uuid, p_task uuid, p_targets jsonb, p_by text, p_actor uuid) returns int language plpgsql as $$
declare c text; t int; cur int; changed int := 0;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text || coalesce(p_task::text,''), 0));
  for c, t in select key, (value->>'points')::int from jsonb_each(p_targets) loop
    select coalesce(sum(points),0) into cur from point_ledger
      where user_id = p_user and task_id is not distinct from p_task and component = c;
    if cur <> t then
      insert into point_ledger(user_id, task_id, component, points, reason, awarded_by, actor_id)
      values (p_user, p_task, c, t - cur, p_targets->c->>'reason', p_by, p_actor);
      changed := changed + 1;
    end if;
  end loop;
  return changed;
end $$;

create function mark_leaderboard_dirty() returns trigger language plpgsql as $$
begin update leaderboard_state set dirty = true where not dirty; return null; end $$;
create trigger ledger_dirty after insert or update or delete on point_ledger for each statement execute function mark_leaderboard_dirty();
create trigger users_dirty after insert or update or delete on users for each statement execute function mark_leaderboard_dirty();
create trigger badges_dirty after insert or update or delete on user_badges for each statement execute function mark_leaderboard_dirty();

-- Rebuilds the cache at most every 5 seconds. Returns true when it did.
create function refresh_leaderboard(p_force boolean default false) returns boolean language plpgsql as $$
begin
  if not p_force and coalesce((select value->>'freeze_leaderboard' from site_settings where key='toggles'),'false') = 'true' then return false; end if;
  if not p_force and not exists (select 1 from leaderboard_state where dirty and refreshed_at < now() - interval '5 seconds') then return false; end if;
  if not pg_try_advisory_xact_lock(424242) then return false; end if;
  update leaderboard_state set dirty = false, refreshed_at = now();
  delete from leaderboard_cache;
  insert into leaderboard_cache(user_id, rank, points, name, nickname, avatar, course, semester, badges)
  select u.id, rank() over (order by coalesce(l.total,0) desc), coalesce(l.total,0), u.name,
         coalesce(nullif(u.nickname,''), split_part(u.name,' ',1)), u.avatar, u.course, u.semester,
         coalesce((select array_agg(b.badge_key order by bd.sort) from user_badges b join badges bd on bd.key=b.badge_key where b.user_id=u.id), '{}')
  from users u left join (select user_id, sum(points)::int total from point_ledger group by 1) l on l.user_id = u.id
  where u.role = 'student' and u.active;
  return true;
end $$;

-- Hands out at most p_parallel jobs across all server instances.
create function claim_grading_jobs(p_parallel int) returns setof uuid language plpgsql as $$
declare running int;
begin
  perform pg_advisory_xact_lock(424243);
  update grading_jobs set status='pending' where status='running' and locked_until < now();
  select count(*) into running from grading_jobs where status='running';
  return query
    update grading_jobs j set status='running', attempts=j.attempts+1, locked_until=now()+interval '3 minutes', updated_at=now()
    where j.submission_id in (
      select g.submission_id from grading_jobs g where g.status='pending' and g.run_after <= now()
      order by g.run_after limit greatest(0, p_parallel - running) for update skip locked)
    returning j.submission_id;
end $$;

-- Row level security --------------------------------------------------------
do $$ begin create role mp_student nologin; exception when duplicate_object then null; end $$;
do $$ begin execute format('grant mp_student to %I with set true', current_user); end $$;
do $$ begin execute format('grant usage on schema %I to mp_student', current_schema()); end $$;

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = current_schema() loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

create function app_user() returns uuid language sql stable as $$ select nullif(current_setting('app.user_id', true), '')::uuid $$;

grant select on submissions, point_ledger, user_badges, theme_spins, twist_completions, help_tickets, helper_messages,
  finale_unlocks, feedback_responses, result_cards, certificates, checkins, gallery_votes, users,
  tasks, twists, leaderboard_cache, announcements, timeline_items, badges to mp_student;

create policy own on users for select to mp_student using (id = app_user());
create policy own on point_ledger for select to mp_student using (user_id = app_user());
create policy own on user_badges for select to mp_student using (user_id = app_user());
create policy own on theme_spins for select to mp_student using (user_id = app_user());
create policy own on twist_completions for select to mp_student using (user_id = app_user());
create policy own on help_tickets for select to mp_student using (user_id = app_user());
create policy own on helper_messages for select to mp_student using (user_id = app_user());
create policy own on finale_unlocks for select to mp_student using (user_id = app_user());
create policy own on feedback_responses for select to mp_student using (user_id = app_user());
create policy own on result_cards for select to mp_student using (user_id = app_user());
create policy own on certificates for select to mp_student using (user_id = app_user());
create policy own on checkins for select to mp_student using (user_id = app_user());
create policy own on gallery_votes for select to mp_student using (voter_id = app_user());
create policy visible on tasks for select to mp_student using (status in ('live','closed'));
create policy visible on twists for select to mp_student using (fired_at is not null and exists (select 1 from tasks t where t.id = task_id));
-- Retracted tasks hide their submissions too, because the tasks policy applies inside this subquery.
create policy own on submissions for select to mp_student using (user_id = app_user() and exists (select 1 from tasks t where t.id = task_id));
create policy everyone on leaderboard_cache for select to mp_student using (true);
create policy everyone on announcements for select to mp_student using (cleared_at is null);
create policy everyone on timeline_items for select to mp_student using (true);
create policy everyone on badges for select to mp_student using (true);
