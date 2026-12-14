import { z } from 'zod'
import { defaultSettings, categories, equipment, tables, type Base, type Dataset, type Rows, type TableName } from '../types'
import { LogDB, settingsId } from './db'
import { dayKey } from './stats'

const id = z.string().uuid()
const instant = z.string().datetime({ precision: 3 })
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  const parsed = new Date(value+'T00:00:00.000Z')
  return Number.isFinite(+parsed) && parsed.toISOString().slice(0,10) === value && value >= '0001-01-01'
})
const base = z.object({ id, user_id:id, created_at:instant, updated_at:instant, deleted_at:instant.nullable() })
const number = z.number().finite().min(0).max(10000)
const count = (max: number, min = 0) => z.number().int().min(min).max(max)
const name = z.string().trim().min(1).max(80)
const notes = z.string().max(4000)
const factor = z.number().finite().min(0.001).max(5).nullable()
export const schema = z.object({
  format: z.literal('iron-log'), version:z.literal(1), exported_at:instant,
  data:z.object({
    exercises:z.array(base.extend({ name,category:z.enum(categories),equipment:z.enum(equipment),bodyweight_factor:factor })),
    workouts:z.array(base.extend({ date,duration_minutes:count(1440),notes })),
    workout_sets:z.array(base.extend({
      workout_id:id,exercise_id:id,set_number:count(100000,1),weight:number,reps:count(10000),
      rpe:z.number().finite().min(0).max(10).nullable(),rir:z.number().finite().min(0).max(100).nullable(),
      set_type:z.enum(['warmup','working','drop','failure','superset']),count_volume:z.boolean(),bodyweight_kg:number.nullable(),bodyweight_factor_snapshot:factor,
    })),
    templates:z.array(base.extend({ name })),
    template_items:z.array(base.extend({ template_id:id,exercise_id:id,position:count(100000,1),sets:count(50,1),reps:count(10000),weight:number.nullable() })),
    body_metrics:z.array(base.extend({ date,weight:number.positive().nullable(),body_fat:z.number().finite().min(0).max(100).nullable(),waist_cm:number.positive().nullable(),notes })),
    goals:z.array(base.extend({ kind:z.enum(['weekly_workouts','exercise_weight']),exercise_id:id.nullable(),target:number.positive() })),
    settings:z.array(base.extend({ unit:z.enum(['kg','lb']),rest_seconds:count(3600,5),show_rpe:z.boolean(),theme:z.enum(['dark','light']) })),
  }),
})

export function validateBackup(raw: unknown) {
  const parsed = schema.safeParse(raw)
  if (!parsed.success) throw new Error('备份格式无效：'+parsed.error.issues[0].path.join('.'))
  const { data } = parsed.data
  const ids = new Map<string, Set<string>>()
  const owners = new Set<string>()
  for (const table of tables) {
    const entries = data[table]
    ids.set(table, new Set(entries.map(row => row.id)))
    if (ids.get(table)!.size !== entries.length) throw new Error(table+' 存在重复 ID')
    if (entries.length > 100000) throw new Error(table+' 超出记录上限')
    for (const row of entries) {
      owners.add(row.user_id)
      if (row.updated_at < row.created_at || (row.deleted_at && row.deleted_at > row.updated_at)) throw new Error('记录时间顺序不合法')
    }
  }
  if (owners.size > 1 || data.settings.length > 1 || data.settings.some(s => s.id !== settingsId || s.deleted_at)) throw new Error('账户或设置记录无效')
  const has = (table: string, value: string) => ids.get(table)!.has(value)
  if (data.workout_sets.some(r => !has('workouts',r.workout_id) || !has('exercises',r.exercise_id)) ||
      data.template_items.some(r => !has('templates',r.template_id) || !has('exercises',r.exercise_id)) ||
      data.goals.some(r => r.kind === 'exercise_weight' ? !r.exercise_id || !has('exercises',r.exercise_id) :
        r.exercise_id !== null || !Number.isInteger(r.target) || r.target > 99)) throw new Error('关联记录或目标无效')
  return data
}

export async function restore(db: LogDB, data: Dataset, replace = false) {
  await db.transaction('rw',db.tables,async () => {
    const target = await db.snapshot()
    const newest = tables.flatMap(name => target[name].map(r => r.updated_at)).sort().at(-1)
    const incoming = tables.flatMap(name => data[name].map(r => r.updated_at)).sort().at(-1)
    const now = new Date(Math.max(Date.now(), newest ? Date.parse(newest)+1 : 0, incoming ? Date.parse(incoming)+1 : 0)).toISOString()
    for (const name of tables) {
      const ids = new Set(data[name].map(row => row.id))
      const copy = (row: Base) => ({ ...row, user_id:db.userId, updated_at:now })
      const deleted = replace ? target[name].filter(row => !row.deleted_at && !ids.has(row.id)).map(row =>
        name === 'settings' ? { ...copy(row), ...defaultSettings } : { ...copy(row), deleted_at:now }) : []
      const existing = new Map(target[name].map(row => [row.id,row.updated_at]))
      const imported = data[name].filter(row => replace || (existing.get(row.id) ?? '') < row.updated_at)
        .map(row => copy(row))
      const table = db.rows(name)
      await table.bulkPut([...deleted,...imported] as Rows[TableName][])
    }
  })
}

export const backupJson = (data: Dataset) => JSON.stringify({format:'iron-log',version:1,exported_at:new Date().toISOString(),data},null,2)
export function backupCsv(data: Dataset) {
  const workouts = new Map(data.workouts.filter(r => !r.deleted_at).map(r => [r.id,r]))
  const exercises = new Map(data.exercises.filter(r => !r.deleted_at).map(r => [r.id,r]))
  const rows: (string|number|null)[][] = [['日期','训练时长（分钟）','训练备注','动作','肌群','组序号','重量（kg）','次数','RPE','RIR','组类型','计入容量','记录体重（kg）','体重系数']]
  for (const s of data.workout_sets) {
    const w = workouts.get(s.workout_id)
    const e = exercises.get(s.exercise_id)
    if (s.deleted_at || !w || !e) continue
    rows.push([w.date,w.duration_minutes,w.notes,e.name,e.category,s.set_number,s.weight,s.reps,s.rpe,s.rir,s.set_type,s.count_volume ? 1 : 0,s.bodyweight_kg,s.bodyweight_factor_snapshot])
  }
  const cell = (value: string|number|null) => {
    const clean = String(value ?? '')
    return '"'+(/^[\s]*[=+\-@]/.test(clean) || /^[\t\r\n]/.test(clean) ? "'"+clean : clean).replace(/"/g,'""')+'"'
  }
  return '\uFEFF'+rows.map(row => row.map(cell).join(',')).join('\r\n')
}
export function download(content: string, extension: 'json' | 'csv') {
  const url = URL.createObjectURL(new Blob([content],{type:extension === 'json' ? 'application/json' : 'text/csv;charset=utf-8'}))
  const link = document.createElement('a')
  link.href = url
  link.download = 'iron-log-'+dayKey()+'.'+extension
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url),30000)
}
