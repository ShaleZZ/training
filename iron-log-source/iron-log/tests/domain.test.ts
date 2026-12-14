import assert from 'node:assert/strict'
import { test } from 'node:test'
import { indexedDB, IDBKeyRange } from 'fake-indexeddb'
import { backupCsv, backupJson, restore, validateBackup } from '../src/lib/backup'
import { draftSet, fixedId, fresh, guest, LogDB, patch, remove, seed, wins } from '../src/lib/db'
import { analyze, dayKey, epley, fromDisplay, period, streak, toDisplay } from '../src/lib/stats'

function database() { return new LogDB(guest,'-test-'+crypto.randomUUID(),{indexedDB,IDBKeyRange}) }

test('热身、显式计入、自重体重快照、PR 和本地日期保持一致', async()=>{
  const db=database()
  await seed(db,false)
  const bench=(await db.rows('exercises').get(fixedId(1)))!
  const pull=(await db.rows('exercises').get(fixedId(11)))!
  const crunch=(await db.rows('exercises').get(fixedId(13)))!
  const workout={...fresh(guest),date:'2026-12-13',duration_minutes:40,notes:''}
  const second={...fresh(guest),date:'2026-12-14',duration_minutes:50,notes:''}
  await db.rows('workouts').bulkAdd([workout,second])
  await db.rows('workout_sets').bulkAdd([
    draftSet(db,bench,workout,1,null,{weight:30,reps:10,set_type:'warmup'}),
    draftSet(db,bench,workout,2,null,{weight:50,reps:8}),
    draftSet(db,pull,workout,1,70,{reps:5}),
    draftSet(db,crunch,workout,1,70,{reps:12}),
    draftSet(db,bench,second,1,null,{weight:50,reps:10}),
    draftSet(db,bench,second,2,null,{weight:20,reps:10,set_type:'warmup',count_volume:true}),
  ])
  await patch(db,'exercises',pull.id,{bodyweight_factor:0.9})
  const report=analyze(await db.snapshot())
  assert.deepEqual(report.sessions.map(s=>s.volume),[750,700])
  assert.equal(report.sessions[0].groups.find(g=>g.exercise.id===crunch.id)?.reps,12)
  assert.equal(report.prs.find(p=>p.workoutId===second.id && p.type==='e1rm')?.value,epley(50,10))
  assert.equal(report.prs.some(p=>p.workoutId===second.id && p.type==='volume'),false)
  assert.equal(report.prs.find(p=>p.workoutId===second.id && p.type==='reps' && p.load===50)?.value,10)
  assert.equal(streak(report.days,'2026-12-14'),2)
  assert.deepEqual(period('2026-12-13','week'),['2026-12-07','2026-12-13'])
  assert.equal(dayKey(new Date(2026,11,13,23,59)),'2026-12-13')
  assert.equal(fromDisplay(toDisplay(47.5,'lb'),'lb'),47.5)
  await remove(db,'workouts',workout.id)
  assert.equal(analyze(await db.snapshot()).days.has(workout.date),false)
  assert.ok((await db.rows('workout_sets').where('workout_id').equals(workout.id).toArray()).every(s=>s.deleted_at))
  db.close()
})

test('JSON 校验拒绝坏日期、混合账户和悬空关联，替换恢复保留删除标记', async()=>{
  const db=database()
  await seed(db,false)
  const workout={...fresh(guest),date:'2026-12-14',duration_minutes:35,notes:'=1+1'}
  const exercise=(await db.rows('exercises').get(fixedId(1)))!
  await db.rows('workouts').add(workout)
  await db.rows('workout_sets').add(draftSet(db,exercise,workout,1,null,{weight:65,reps:6}))
  const file=JSON.parse(backupJson(await db.snapshot()))
  const valid=validateBackup(file)
  assert.match(backupCsv(valid),/"'=1\+1"/)
  assert.throws(()=>validateBackup({...file,data:{...file.data,exercises:[]}}),/关联/)
  assert.throws(()=>validateBackup({...file,data:{...file.data,workouts:[{...workout,date:'2026-02-30'}]}}),/格式/)
  assert.throws(()=>validateBackup({...file,data:{...file.data,workouts:[{...workout,user_id:crypto.randomUUID()}]}}),/账户/)
  const extra={...workout,...fresh(guest)}
  await db.rows('workouts').add(extra)
  await restore(db,valid,true)
  assert.ok((await db.rows('workouts').get(extra.id))?.deleted_at)
  assert.equal(analyze(await db.snapshot()).sessions[0].volume,390)
  assert.equal(wins({...workout,deleted_at:workout.updated_at},workout),true)
  db.close()
})
