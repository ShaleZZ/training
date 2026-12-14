import { createContext, useContext } from 'react'
import type { LogDB } from './lib/db'
import type { analyze } from './lib/stats'
import type { Dataset, Page, Settings, Workout } from './types'
import type { Session } from '@supabase/supabase-js'

export type Runtime = {
  db:LogDB; data:Dataset; analysis:ReturnType<typeof analyze>; settings:Pick<Settings,'unit'|'rest_seconds'|'show_rpe'|'theme'>;
  page:Page; navigate:(page:Page)=>void; selected:string|null; edit:(workout:Workout)=>void; selectedDate:string;
  setDate:(date:string)=>void; goExercise:(id:string)=>void; exerciseId:string|null;
  notify:(message:string)=>void; guard:(job:()=>Promise<unknown>,message?:string)=>Promise<boolean>;
  online:boolean; syncStatus:string; requestSync:()=>void; session:Session|null; demo:boolean; standalone:boolean;
  lock:()=>void; restEnd:number|null; setRestEnd:(end:number|null)=>void
}
export const Context = createContext<Runtime|null>(null)
export function useLog() {
  const context = useContext(Context)
  if (!context) throw new Error('Missing runtime')
  return context
}
