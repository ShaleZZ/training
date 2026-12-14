import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PGlite } from '@electric-sql/pglite'

test('Postgres RLS、统计视图、软删除和同步冲突', async()=>{
  const db=new PGlite()
  const self='00000000-0000-4000-8000-000000000001'
  const other='00000000-0000-4000-8000-000000000002'
  const id='10000000-0000-4000-8000-000000000001'
  const session='20000000-0000-4000-8000-000000000001'
  const set='30000000-0000-4000-8000-000000000001'
  const stamp='2026-12-14T10:00:00.000Z'
  try {
    await db.exec(`
      create role anon; create role authenticated;
      create schema auth; create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema auth to anon, authenticated;
      insert into auth.users values ('${self}'),('${other}');
    `)
    await db.exec(await readFile(new URL('../supabase/schema.sql',import.meta.url),'utf8'))
    await db.exec(`set role authenticated; set request.jwt.claim.sub = '${self}';`)
    async function merge(relation:string,row:Record<string,unknown>) {
      return db.query<{result:unknown[]}>('select merge_log_rows($1,$2::jsonb) result',[relation,JSON.stringify([row])])
    }
    const base={user_id:self,created_at:stamp,updated_at:stamp,deleted_at:null}
    await merge('exercises',{...base,id,name:'卧推',category:'胸',equipment:'杠铃',bodyweight_factor:null})
    const workout={...base,id:session,date:'2026-12-14',duration_minutes:40,notes:''}
    await merge('workouts',workout)
    const loaded={...base,id:set,workout_id:session,exercise_id:id,set_number:1,weight:50,reps:10,rpe:null,rir:null,
      set_type:'working',count_volume:true,bodyweight_kg:null,bodyweight_factor_snapshot:null}
    await merge('workout_sets',loaded)
    await db.exec(`insert into workout_sets (user_id,workout_id,exercise_id,set_number,weight,reps,set_type)
      values ('${self}','${session}','${id}',2,30,10,'warmup');`)
    const volume=await db.query<{volume_kg:string;prs:number}>('select volume_kg,prs::int from calendar_days')
    assert.deepEqual(volume.rows,[{volume_kg:'500',prs:4}])
    assert.equal((await db.query<{week:string}>('select week_start::text week from weekly_volume')).rows[0].week,'2026-12-14')
    const newest={...workout,duration_minutes:48,updated_at:'2026-12-15T10:00:00.000Z'}
    await merge('workouts',newest)
    const stale=await merge('workouts',{...workout,duration_minutes:70})
    assert.equal((stale.rows[0].result[0] as typeof workout).duration_minutes,48)
    await merge('workout_sets',{...loaded,deleted_at:stamp})
    await merge('workout_sets',loaded)
    assert.equal((await db.query<{volume_kg:string}>('select volume_kg from workout_volume')).rows[0].volume_kg,'0')
    await db.exec(`set request.jwt.claim.sub = '${other}';`)
    assert.deepEqual((await db.query('select * from calendar_days')).rows,[])
    await assert.rejects(merge('workouts',workout),/Invalid account/)
    await assert.rejects(db.exec(`insert into workout_sets (user_id,workout_id,exercise_id,set_number)
      values ('${other}','${session}','${id}',1);`),/foreign key/)
  } finally { await db.close() }
})
