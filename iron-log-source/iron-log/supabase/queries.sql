-- Execute as the authenticated role. RLS scopes every view to auth.uid().
-- Action and session volume
select * from public.exercise_workout_stats
where exercise_id = :exercise_id::uuid order by date desc;
select * from public.workout_volume where workout_id = :workout_id::uuid;

-- Action PR timeline and strongest count at each load
select date,type,score,load_kg,workout_id from public.pr_history
where exercise_id = :exercise_id::uuid order by date desc,type;
select round(load_kg,6) load_kg,max(reps) max_reps from public.live_set_stats
where exercise_id = :exercise_id::uuid and count_volume and reps > 0
group by round(load_kg,6) order by load_kg desc;
select date,score,workout_id from public.pr_history where type='volume' order by date desc;

-- Month calendar, weekly and monthly summaries
select * from public.calendar_days
where date >= :month_start::date and date < (:month_start::date + interval '1 month')::date order by date;
select * from public.weekly_volume where week_start = date_trunc('week', :local_day::date::timestamp)::date;
select * from public.monthly_volume where month_start = date_trunc('month', :local_day::date::timestamp)::date;

-- Primary muscle volume for a local-date range
select category,sum(volume_kg) volume_kg from public.live_set_stats
where date between :from_day::date and :to_day::date group by category order by volume_kg desc;

