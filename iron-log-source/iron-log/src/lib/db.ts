import Dexie, { type Table } from 'dexie'
import { addDays } from 'date-fns'
import { tables, defaultSettings, type Base, type Dataset, type Exercise, type Rows, type TableName, type Workout, type WorkoutSet } from '../types'
import { dayKey } from './stats'

export const guest = '00000000-0000-4000-8000-000000000001'
export const demoUser = '00000000-0000-4000-8000-000000000002'
export const fixedId = (n: number) => '10000000-0000-4000-8000-' + String(n).padStart(12, '0')
export const settingsId = fixedId(100)
const seedTime = '2025-01-01T00:00:00.000Z'
export const fresh = (user: string, id: string = crypto.randomUUID(), stamp = new Date().toISOString()): Base =>
  ({ id, user_id:user, created_at:stamp, updated_at:stamp, deleted_at:null })

export class LogDB extends Dexie {
  constructor(public userId: string, isolation = '', deps?: { indexedDB: IDBFactory; IDBKeyRange: typeof IDBKeyRange }) {
    super('iron-log-v1-'+userId+isolation, deps)
    this.version(1).stores({
      exercises: 'id,category,updated_at', workouts: 'id,date,updated_at', workout_sets: 'id,workout_id,exercise_id,updated_at',
      templates: 'id,updated_at', template_items: 'id,template_id,exercise_id,updated_at',
      body_metrics: 'id,date,updated_at', goals: 'id,kind,updated_at', settings: 'id,updated_at',
    })
  }
  rows<K extends TableName>(name: K): Table<Rows[K], string> { return this.table(name) }
  async snapshot(): Promise<Dataset> {
    return this.transaction('r', this.tables, async () => Object.fromEntries(
      await Promise.all(tables.map(async name => [name, await this.rows(name).toArray()])),
    ) as Dataset)
  }
}
export function wins(a: Base, b?: Base) {
  return !b || a.updated_at > b.updated_at || (a.updated_at === b.updated_at && !!a.deleted_at && !b.deleted_at)
}
export async function patch<K extends TableName>(db: LogDB, table: K, id: string, delta: Partial<Rows[K]> | ((row: Rows[K])=>Partial<Rows[K]>)) {
  return db.transaction('rw', db.rows(table), async () => {
    const row=await db.rows(table).get(id)
    if (!row || row.deleted_at) return
    const change=typeof delta==='function' ? delta(row) : delta
    if(Object.entries(change).every(([key,value])=>row[key as keyof Rows[K]]===value))return
    await db.rows(table).put({ ...row, ...change, updated_at:new Date(Math.max(Date.now(), Date.parse(row.updated_at)+1)).toISOString() })
  })
}
export async function remove(db: LogDB, table: TableName, id: string) {
  await db.transaction('rw', db.tables, async () => {
    const delta = { deleted_at:new Date().toISOString() }
    if (table === 'workouts' || table === 'templates') {
      const child = table === 'workouts' ? 'workout_sets' : 'template_items'
      const foreignKey = table === 'workouts' ? 'workout_id' : 'template_id'
      const list = await db.rows(child).where(foreignKey).equals(id).toArray()
      for (const row of list) await patch(db, child, row.id, delta)
    }
    await patch(db, table, id, delta)
  })
}

const library: Array<[Exercise['name'], Exercise['category'], Exercise['equipment'], number?]> = [
  ['杠铃卧推','胸','杠铃'], ['上斜哑铃卧推','胸','哑铃'], ['杠铃深蹲','腿','杠铃'],
  ['罗马尼亚硬拉','腿','杠铃'], ['高位下拉','背','固定器械'], ['杠铃划船','背','杠铃'],
  ['哑铃肩推','肩','哑铃'], ['哑铃侧平举','肩','哑铃'], ['哑铃弯举','手臂','哑铃'],
  ['绳索下压','手臂','绳索'], ['引体向上','背','自重',1], ['俯卧撑','胸','自重',0.65],
  ['卷腹','核心','自重'], ['跑步','有氧','其他'], ['腿举','腿','固定器械'], ['平板支撑','核心','自重'],
]
const builtIn: Array<[string, number[]]> = [
  ['推 · 胸肩三头',[1,2,7,10]], ['拉 · 背与二头',[5,6,9]], ['腿 · 下肢力量',[3,4,15]],
  ['全身 A',[3,1,6]], ['全身 B',[4,7,11]],
]
export async function seed(db: LogDB, sample: boolean) {
  await db.transaction('rw', db.tables, async () => {
    if (await db.rows('settings').get(settingsId)) return
    const row = (n: number) => fresh(db.userId, fixedId(n), seedTime)
    await db.rows('exercises').bulkPut(library.map(([name,category,equipment,bodyweight_factor],i) =>
      ({ ...row(i+1), name, category, equipment, bodyweight_factor:bodyweight_factor ?? null })))
    await db.rows('settings').put({ ...row(100), ...defaultSettings })
    await db.rows('templates').bulkPut(builtIn.map(([name], i) => ({ ...row(200+i),name })))
    await db.rows('template_items').bulkPut(builtIn.flatMap(([,ids], i) => ids.map((id,j) =>
      ({ ...row(300+i*10+j), template_id:fixedId(200+i),exercise_id:fixedId(id),position:j+1,sets:3,reps:8,weight:null }))))
    if (!sample) return
    for (const [i, offset] of [-18,-14,-11,-8,-5,-2,0].entries()) {
      const date = dayKey(addDays(new Date(),offset))
      const workout = { ...row(500+i),date,duration_minutes: i === 6 ? 45 : 38+i*2, notes:'' }
      await db.rows('workouts').put(workout)
      const movements: [number,number[]][] = i === 6 ? [[1,[40,60,60,60]],[2,[22.5,22.5,22.5]]] :
        i%3===1 ? [[3,[60,70+i*2.5,70+i*2.5]],[4,[45,55+i*2.5,55+i*2.5]]] :
        i%3===2 ? [[5,[35,40+i*2.5,40+i*2.5]],[6,[35,40+i*2.5,40+i*2.5]]] :
        [[1,[40,50+i*2.5,50+i*2.5]],[2,[17.5+i*0.5,17.5+i*0.5]]]
      await db.rows('workout_sets').bulkPut(movements.flatMap(([exercise,weights], j) =>
        weights.map((weight,k) => {
          const warmup = j===0 && k===0
          return { ...row(1000+i*100+j*10+k), workout_id:workout.id, exercise_id:fixedId(exercise),
            set_number:k+1, weight, reps:warmup ? 12 : i===6 && j===0 ? 8 : 10, rpe:warmup ? null : 8+(k%3)*0.5,
            rir:null, set_type:warmup ? 'warmup' as const : 'working' as const, count_volume:!warmup,
            bodyweight_kg:null, bodyweight_factor_snapshot:null }
        })))
      await db.rows('body_metrics').put({ ...row(900+i),date,weight:75-i*0.28,body_fat:19-i*0.23,waist_cm:82-i*0.3,notes:'' })
    }
    await db.rows('goals').bulkPut([
      { ...row(920), kind:'weekly_workouts', exercise_id:null, target:3 },
      { ...row(921), kind:'exercise_weight', exercise_id:fixedId(1), target:80 },
    ])
  })
}

export function draftSet(db: LogDB, exercise: Exercise, workout: Workout, number: number, bodyweight: number | null, source?: Partial<WorkoutSet>): WorkoutSet {
  const set_type = source?.set_type ?? 'working'
  return {
    ...fresh(db.userId), workout_id:workout.id, exercise_id:exercise.id, set_number:number,
    weight:source?.weight ?? 0, reps:source?.reps ?? 0, rpe:source?.rpe ?? null, rir:source?.rir ?? null,
    set_type, count_volume:source?.count_volume ?? set_type !== 'warmup',
    bodyweight_kg:exercise.equipment === '自重' ? bodyweight : null, bodyweight_factor_snapshot:exercise.bodyweight_factor,
  }
}
export function weightAt(data: Dataset, date: string) {
  return data.body_metrics.filter(m => !m.deleted_at && m.weight !== null && m.date <= date)
    .sort((a,b) => b.date.localeCompare(a.date) || b.updated_at.localeCompare(a.updated_at))[0]?.weight ?? null
}
export function previousSet(data: Dataset, workout: Workout, exerciseId: string) {
  const candidates = data.workouts.filter(w => !w.deleted_at && w.id !== workout.id &&
    (w.date < workout.date || (w.date === workout.date && (w.created_at < workout.created_at || (w.created_at === workout.created_at && w.id < workout.id)))))
    .sort((a,b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id))
  for (const candidate of candidates) {
    const groups = data.workout_sets.filter(s => !s.deleted_at && s.exercise_id === exerciseId && s.workout_id === candidate.id && s.reps > 0)
      .sort((a,b) => b.set_number-a.set_number)
    const set = groups.find(s => s.count_volume) ?? groups[0]
    if (set) return set
  }
}
