export const categories = ['胸','背','腿','肩','手臂','核心','有氧'] as const
export const equipment = ['杠铃','哑铃','固定器械','绳索','自重','其他'] as const
export const setLabels = { warmup: '热身', working: '正式', drop: '递减', failure: '力竭', superset: '超级组' } as const
export const muscleColors: Record<Category, string> = {
  胸: '#ff7846', 背: '#69b8fc', 腿: '#74cda0', 肩: '#eab362', 手臂: '#b29ef1', 核心: '#e78bb1', 有氧: '#52ced1',
}
export type Category = typeof categories[number]
export type Equipment = typeof equipment[number]
export type SetType = keyof typeof setLabels
export type Unit = 'kg' | 'lb'
export type Base = { id: string; user_id: string; created_at: string; updated_at: string; deleted_at: string | null }
export type Exercise = Base & { name: string; category: Category; equipment: Equipment; bodyweight_factor: number | null }
export type Workout = Base & { date: string; duration_minutes: number; notes: string }
export type WorkoutSet = Base & {
  workout_id: string; exercise_id: string; set_number: number; weight: number; reps: number;
  rpe: number | null; rir: number | null; set_type: SetType; count_volume: boolean;
  bodyweight_kg: number | null; bodyweight_factor_snapshot: number | null;
}
export type Template = Base & { name: string }
export type TemplateItem = Base & { template_id: string; exercise_id: string; position: number; sets: number; reps: number; weight: number | null }
export type BodyMetric = Base & { date: string; weight: number | null; body_fat: number | null; waist_cm: number | null; notes: string }
export type Goal = Base & { kind: 'weekly_workouts' | 'exercise_weight'; exercise_id: string | null; target: number }
export type Settings = Base & { unit: Unit; rest_seconds: number; show_rpe: boolean; theme: 'dark' | 'light' }
export type Rows = { exercises: Exercise; workouts: Workout; workout_sets: WorkoutSet; templates: Template;
  template_items: TemplateItem; body_metrics: BodyMetric; goals: Goal; settings: Settings }
export const tables = ['exercises','workouts','templates','body_metrics','settings','workout_sets','template_items','goals'] as const
export type TableName = typeof tables[number]
export type Dataset = { [K in TableName]: Rows[K][] }
export type Page = 'today' | 'calendar' | 'exercises' | 'stats' | 'settings' | 'templates' | 'body'
export const defaultSettings = { unit: 'kg', rest_seconds: 90, show_rpe: true, theme: 'dark' } as const
