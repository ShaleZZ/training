begin;

-- Composite keys keep foreign references inside the authenticated account.
create table public.exercises (
    user_id uuid not null references auth.users(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, id),
  check (created_at <= updated_at and (deleted_at is null or deleted_at <= updated_at)),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  category text not null check (category in ('胸','背','腿','肩','手臂','核心','有氧')),
  equipment text not null check (equipment in ('杠铃','哑铃','固定器械','绳索','自重','其他')),
  bodyweight_factor numeric check (bodyweight_factor between 0.001 and 5)
);
create table public.workouts (
    user_id uuid not null references auth.users(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, id),
  check (created_at <= updated_at and (deleted_at is null or deleted_at <= updated_at)),
  date date not null check (date between date '0001-01-01' and date '9999-12-31'),
  duration_minutes integer not null default 0 check (duration_minutes between 0 and 1440),
  notes text not null default '' check (char_length(notes) <= 4000)
);
create table public.workout_sets (
    user_id uuid not null references auth.users(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, id),
  check (created_at <= updated_at and (deleted_at is null or deleted_at <= updated_at)),
  workout_id uuid not null,
  exercise_id uuid not null,
  set_number integer not null check (set_number between 1 and 100000),
  weight numeric not null default 0 check (weight between 0 and 10000),
  reps integer not null default 0 check (reps between 0 and 10000),
  rpe numeric check (rpe between 0 and 10),
  rir numeric check (rir between 0 and 100),
  set_type text not null default 'working' check (set_type in ('working','warmup','drop','failure','superset')),
  count_volume boolean not null,
  bodyweight_kg numeric check (bodyweight_kg between 0 and 10000),
  bodyweight_factor_snapshot numeric check (bodyweight_factor_snapshot between 0.001 and 5),
  foreign key (user_id, workout_id) references public.workouts(user_id,id) on delete cascade,
  foreign key (user_id, exercise_id) references public.exercises(user_id,id)
);
create function public.default_set_volume() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.count_volume is null then new.count_volume := new.set_type <> 'warmup'; end if;
  return new;
end;
$$;
create trigger workout_sets_volume_default before insert on public.workout_sets
for each row execute function public.default_set_volume();

create table public.templates (
    user_id uuid not null references auth.users(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, id),
  check (created_at <= updated_at and (deleted_at is null or deleted_at <= updated_at)),
  name text not null check (char_length(btrim(name)) between 1 and 80)
);
create table public.template_items (
    user_id uuid not null references auth.users(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, id),
  check (created_at <= updated_at and (deleted_at is null or deleted_at <= updated_at)),
  template_id uuid not null,
  exercise_id uuid not null,
  position integer not null check (position between 1 and 100000),
  sets integer not null check (sets between 1 and 50),
  reps integer not null check (reps between 0 and 10000),
  weight numeric check (weight between 0 and 10000),
  foreign key (user_id, template_id) references public.templates(user_id,id) on delete cascade,
  foreign key (user_id, exercise_id) references public.exercises(user_id,id)
);
create table public.body_metrics (
    user_id uuid not null references auth.users(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, id),
  check (created_at <= updated_at and (deleted_at is null or deleted_at <= updated_at)),
  date date not null check (date between date '0001-01-01' and date '9999-12-31'),
  weight numeric check (weight > 0 and weight <= 10000),
  body_fat numeric check (body_fat between 0 and 100),
  waist_cm numeric check (waist_cm > 0 and waist_cm <= 10000),
  notes text not null default '' check (char_length(notes) <= 4000)
);
create table public.goals (
    user_id uuid not null references auth.users(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, id),
  check (created_at <= updated_at and (deleted_at is null or deleted_at <= updated_at)),
  kind text not null check (kind in ('weekly_workouts','exercise_weight')),
  exercise_id uuid,
  target numeric not null check (target > 0 and target <= 10000),
  check ((kind = 'weekly_workouts' and exercise_id is null and target <= 99 and target = trunc(target))
    or (kind = 'exercise_weight' and exercise_id is not null)),
  foreign key (user_id, exercise_id) references public.exercises(user_id,id)
);
create table public.settings (
    user_id uuid not null references auth.users(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, id),
  check (created_at <= updated_at and (deleted_at is null or deleted_at <= updated_at)),
  unique (user_id),
  check (id = '10000000-0000-4000-8000-000000000100'::uuid and deleted_at is null),
  unit text not null default 'kg' check (unit in ('kg','lb')),
  rest_seconds integer not null default 90 check (rest_seconds between 5 and 3600),
  show_rpe boolean not null default true,
  theme text not null default 'dark' check (theme in ('light','dark'))
);

create index exercises_category_idx on public.exercises(user_id,category) where deleted_at is null;
create index workouts_date_idx on public.workouts(user_id,date,id) where deleted_at is null;
create index set_workout_idx on public.workout_sets(user_id,workout_id,set_number,id);
create index set_exercise_idx on public.workout_sets(user_id,exercise_id,workout_id);
create index template_items_order_idx on public.template_items(user_id,template_id,position,id);
create index template_items_exercise_idx on public.template_items(user_id,exercise_id);
create index body_date_idx on public.body_metrics(user_id,date) where deleted_at is null;
create index goals_exercise_idx on public.goals(user_id,exercise_id);

do $$
declare rel text;
begin
  foreach rel in array array['exercises','workouts','workout_sets','templates','template_items','body_metrics','goals','settings']
  loop
    execute format('alter table public.%I enable row level security',rel);
    execute format('revoke all on table public.%I from public, anon, authenticated',rel);
    execute format('grant select, insert, update on table public.%I to authenticated',rel);
    execute format('create policy read_own on public.%I for select to authenticated using (user_id = (select auth.uid()))',rel);
    execute format('create policy insert_own on public.%I for insert to authenticated with check (user_id = (select auth.uid()))',rel);
    execute format('create policy update_own on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',rel);
    execute format('create index %I on public.%I (user_id,updated_at,id)', rel||'_sync_idx',rel);
  end loop;
end $$;

-- Atomic row-level last-write-wins. Equal timestamps keep the stored version
-- except when the incoming version is a tombstone. Return the winner to the caller.
create function public.merge_log_rows(relation text, payload jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  account uuid := auth.uid();
  columns text;
  assignment text;
  result jsonb;
begin
  if account is null or relation is null or relation not in
    ('exercises','workouts','workout_sets','templates','template_items','body_metrics','goals','settings') then
    raise exception 'Unauthorized or invalid relation' using errcode = '42501';
  end if;
  if payload is null or jsonb_typeof(payload) <> 'array' or jsonb_array_length(payload) > 200 then
    raise exception 'Invalid sync batch' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(payload) row where row->>'user_id' is distinct from account::text) then
    raise exception 'Invalid account in batch' using errcode = '42501';
  end if;
  select string_agg(quote_ident(attname), ', ' order by attnum),
    string_agg(format('%1$I = excluded.%1$I',attname), ', ' order by attnum)
      filter (where attname not in ('id','user_id'))
  into columns,assignment
  from pg_catalog.pg_attribute
  where attrelid = format('public.%I',relation)::regclass and attnum > 0 and not attisdropped;
  execute format($query$
    insert into public.%1$I as stored (%2$s)
    select %2$s from jsonb_populate_recordset(null::public.%1$I,$1)
    order by id
    on conflict (user_id,id) do update set %3$s
    where excluded.updated_at > stored.updated_at
      or (excluded.updated_at = stored.updated_at and excluded.deleted_at is not null and stored.deleted_at is null)
  $query$,relation,columns,assignment) using payload;
  execute format($query$
    select coalesce(jsonb_agg(to_jsonb(stored)),'[]'::jsonb)
    from public.%I stored
    join jsonb_array_elements($1) incoming on stored.id = (incoming->>'id')::uuid
    where stored.user_id = $2
  $query$,relation) into result using payload,account;
  return result;
end $$;
revoke all on function public.merge_log_rows(text,jsonb) from public, anon;
grant execute on function public.merge_log_rows(text,jsonb) to authenticated;

-- A DATE is already the user's local training day. No UTC conversion is used.
create view public.live_set_stats with (security_invoker = true) as
select w.user_id, w.id workout_id, w.date, w.created_at workout_created_at,
  s.id set_id, s.exercise_id, s.set_number, s.set_type, s.count_volume,
  e.category, e.name, s.reps, loads.load_kg,
  case when s.count_volume then loads.load_kg * s.reps else 0 end volume_kg,
  case when s.count_volume and s.reps > 0 then loads.load_kg * (1 + s.reps::numeric / 30) else 0 end e1rm_kg
from public.workouts w
join public.workout_sets s on (s.user_id,s.workout_id) = (w.user_id,w.id) and s.deleted_at is null
join public.exercises e on (e.user_id,e.id) = (s.user_id,s.exercise_id) and e.deleted_at is null
cross join lateral (select case when e.equipment = '自重'
  then coalesce(s.bodyweight_kg * s.bodyweight_factor_snapshot,0) else s.weight end load_kg) loads
where w.deleted_at is null;

create view public.exercise_workout_stats with (security_invoker = true) as
select user_id,workout_id,date,workout_created_at,exercise_id,category,
  sum(volume_kg) volume_kg, coalesce(sum(reps) filter (where count_volume),0) counted_reps,
  coalesce(max(load_kg) filter (where count_volume and reps > 0),0) max_weight_kg,
  max(e1rm_kg) e1rm_kg
from public.live_set_stats
group by user_id,workout_id,date,workout_created_at,exercise_id,category;

create view public.workout_volume with (security_invoker = true) as
select w.user_id,w.id workout_id,w.date,w.created_at workout_created_at,w.duration_minutes,
  coalesce(sum(s.volume_kg),0) volume_kg, coalesce(bool_or(s.reps > 0),false) completed,
  coalesce(array_agg(distinct s.category) filter (where s.reps > 0),array[]::text[]) categories
from public.workouts w
left join public.live_set_stats s on (s.user_id,s.workout_id) = (w.user_id,w.id)
where w.deleted_at is null
group by w.user_id,w.id,w.date,w.created_at,w.duration_minutes;

create view public.pr_history with (security_invoker = true) as
with candidates as (
  select user_id,workout_id,date,workout_created_at,exercise_id,metric.type,metric.score,null::numeric load_kg
  from public.exercise_workout_stats
  cross join lateral (values ('weight',max_weight_kg),('e1rm',e1rm_kg)) metric(type,score)
  union all
  select user_id,workout_id,date,workout_created_at,exercise_id,'reps',max(reps)::numeric,round(load_kg,6)
  from public.live_set_stats where count_volume and reps > 0
  group by user_id,workout_id,date,workout_created_at,exercise_id,round(load_kg,6)
  union all
  select user_id,workout_id,date,workout_created_at,null::uuid,'volume',volume_kg,null::numeric
  from public.workout_volume
), comparison as (
  select *, max(score) over (
    partition by user_id,exercise_id,type,load_kg order by date,workout_created_at,workout_id
    rows between unbounded preceding and 1 preceding
  ) previous_best from candidates
)
select user_id,workout_id,date,exercise_id,type,score,load_kg
from comparison where score > coalesce(previous_best,0);

create view public.calendar_days with (security_invoker = true) as
with totals as (
  select user_id,date,count(*) workouts,sum(duration_minutes) minutes,sum(volume_kg) volume_kg
  from public.workout_volume where completed group by user_id,date
), muscle_days as (
  select user_id,date,array_agg(distinct category order by category) categories
  from public.live_set_stats where reps > 0 group by user_id,date
), daily_pr as (
  select user_id,date,count(*) prs from public.pr_history group by user_id,date
)
select t.*,m.categories,coalesce(p.prs,0) prs
from totals t join muscle_days m using (user_id,date) left join daily_pr p using (user_id,date);

create view public.weekly_volume with (security_invoker = true) as
select user_id, date_trunc('week',date::timestamp)::date week_start,
  sum(volume_kg) volume_kg, sum(workouts) workouts, count(*) training_days, sum(minutes) minutes
from public.calendar_days
group by user_id,date_trunc('week',date::timestamp)::date;

create view public.monthly_volume with (security_invoker = true) as
select user_id, date_trunc('month',date::timestamp)::date month_start,
  sum(volume_kg) volume_kg, sum(workouts) workouts, count(*) training_days, sum(minutes) minutes
from public.calendar_days
group by user_id,date_trunc('month',date::timestamp)::date;

revoke all on public.live_set_stats, public.exercise_workout_stats, public.workout_volume, public.pr_history,
  public.calendar_days, public.weekly_volume, public.monthly_volume from public, anon, authenticated;
grant select on public.live_set_stats, public.exercise_workout_stats, public.workout_volume, public.pr_history,
  public.calendar_days, public.weekly_volume, public.monthly_volume to authenticated;
commit;

