import { addDays, endOfMonth, endOfWeek, format, parseISO, startOfMonth, startOfWeek } from 'date-fns'
import type { Dataset, Exercise, Unit, Workout, WorkoutSet } from '../types'

export const dayKey = (date = new Date()) => format(date, 'yyyy-MM-dd')
export const lbPerKg = 2.2046226218
export const toDisplay = (kg: number, unit: Unit) => unit === 'lb' ? kg * lbPerKg : kg
export const fromDisplay = (amount: number, unit: Unit) => Math.round((unit === 'lb' ? amount / lbPerKg : amount) * 1e6) / 1e6
export const readable = (n: number, decimals = 1) => n.toLocaleString('zh-CN', { maximumFractionDigits: decimals })
export const byDate = (a: Workout, b: Workout) =>
  a.date.localeCompare(b.date) || a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id)
export const effectiveLoad = (set: WorkoutSet, exercise: Exercise) => exercise.equipment === '自重'
  ? (set.bodyweight_kg ?? 0) * (set.bodyweight_factor_snapshot ?? 0) : set.weight
export const setVolume = (set: WorkoutSet, exercise: Exercise) =>
  set.count_volume ? effectiveLoad(set, exercise) * set.reps : 0
export const epley = (weight: number, reps: number) => weight * (1 + reps / 30)
export type PR = { type: 'weight' | 'e1rm' | 'volume' | 'reps'; value: number; workoutId: string; date: string; exerciseId?: string; load?: number }
export const prLabels = { weight: '最高重量', e1rm: '估算 1RM', volume: '单次训练容量', reps: '同重量次数' }

export function analyze(data: Dataset) {
  const exercises = new Map(data.exercises.filter(e => !e.deleted_at).map(e => [e.id, e]))
  const sets = new Map<string, WorkoutSet[]>()
  for (const set of data.workout_sets) {
    if (set.deleted_at || !exercises.has(set.exercise_id)) continue
    const list = sets.get(set.workout_id) ?? []
    list.push(set)
    sets.set(set.workout_id, list)
  }
  const prs: PR[] = []
  const best = new Map<string, number>()
  const sessions = data.workouts.filter(w => !w.deleted_at).sort(byDate).map(workout => {
    const events = new Map<string, PR>()
    const record = (key: string, event: Omit<PR, 'workoutId' | 'date'>) => {
      if (event.value <= (best.get(key) ?? 0)) return
      best.set(key, event.value)
      events.set(key, { ...event, workoutId: workout.id, date: workout.date })
    }
    const groups = new Map<string, { exercise: Exercise; sets: WorkoutSet[]; volume: number; reps: number; max: number; e1rm: number }>()
    const ordered = (sets.get(workout.id) ?? []).sort((a,b) => a.set_number-b.set_number || a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id))
    let volume = 0
    for (const set of ordered) {
      const exercise = exercises.get(set.exercise_id)!
      const group = groups.get(exercise.id) ?? { exercise, sets: [], volume: 0, reps: 0, max: 0, e1rm: 0 }
      group.sets.push(set)
      groups.set(exercise.id, group)
      if (!set.count_volume || !set.reps) continue
      const load = effectiveLoad(set, exercise)
      const estimate = epley(load, set.reps)
      const amount = setVolume(set, exercise)
      group.reps += set.reps
      group.volume += amount
      group.max = Math.max(group.max, load)
      group.e1rm = Math.max(group.e1rm, estimate)
      volume += amount
      record('weight/'+exercise.id, { type:'weight', value:load, exerciseId:exercise.id })
      record('e1rm/'+exercise.id, { type:'e1rm', value:estimate, exerciseId:exercise.id })
      record('reps/'+exercise.id+'/'+load.toFixed(6), { type:'reps', value:set.reps, exerciseId:exercise.id, load })
    }
    record('volume', { type:'volume', value:volume })
    prs.push(...events.values())
    return { workout, groups: [...groups.values()], volume, prs: [...events.values()] }
  })
  const days = new Map<string, { sessions: typeof sessions; volume: number; minutes: number; categories: Set<Exercise['category']>; prs: number }>()
  for (const session of sessions) {
    const { workout, groups } = session
    if (!groups.some(g => g.sets.some(s => s.reps > 0))) continue
    const day = days.get(workout.date) ?? { sessions: [], volume: 0, minutes: 0, categories: new Set(), prs: 0 }
    day.sessions.push(session)
    day.volume += session.volume
    day.minutes += workout.duration_minutes
    day.prs += session.prs.length
    groups.filter(g => g.sets.some(s => s.reps > 0)).forEach(g => day.categories.add(g.exercise.category))
    days.set(workout.date, day)
  }
  return { sessions, days, prs }
}

export function period(date: string, type: 'week' | 'month') {
  const parsed = parseISO(date)
  const monday = { weekStartsOn: 1 } as const
  return type === 'week'
    ? [dayKey(startOfWeek(parsed, monday)), dayKey(endOfWeek(parsed, monday))]
    : [dayKey(startOfMonth(parsed)), dayKey(endOfMonth(parsed))]
}

export function streak(days: Map<string, unknown>, today: string) {
  let cursor = parseISO(today)
  if (!days.has(today)) cursor = addDays(cursor, -1)
  let count = 0
  while (days.has(dayKey(cursor))) {
    count++
    cursor = addDays(cursor, -1)
  }
  return count
}
