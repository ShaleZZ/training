import { useState, type FormEvent } from 'react'
import { addDays, eachDayOfInterval, parseISO } from 'date-fns'
import { Activity, Dumbbell, Flame, Plus, Target, Trophy, Weight, X } from 'lucide-react'
import { useLog } from '../ctx'
import { fresh, remove } from '../lib/db'
import { dayKey, fromDisplay, period, prLabels, readable, streak, toDisplay } from '../lib/stats'
import { categories, muscleColors, type Goal } from '../types'
import { Confirm, Empty, Modal, Numeric, PageTitle, Panel, Stat } from '../components/ui'
import { Trend } from '../components/Trend'

export function Stats() {
  const { db,analysis,data,settings,guard,navigate }=useLog()
  const [range,setRange]=useState<'week'|'month'>('week')
  const [create,setCreate]=useState(false)
  const [deleting,setDeleting]=useState<Goal|null>(null)
  const today=dayKey()
  const [start,end]=period(today,range)
  const [weekStart,weekEnd]=period(today,'week')
  const finished=analysis.sessions.filter(s=>s.groups.some(g=>g.sets.some(row=>row.reps>0)))
  const sessions=finished.filter(s=>s.workout.date>=start && s.workout.date<=end)
  const weekly=finished.filter(s=>s.workout.date>=weekStart && s.workout.date<=weekEnd).length
  const total=sessions.reduce((sum,s)=>sum+s.volume,0)
  const value=(n:number)=>readable(toDisplay(n,settings.unit))
  const chart=eachDayOfInterval({start:parseISO(start),end:parseISO(end)}).filter(d=>d<=addDays(parseISO(today),0))
    .map(d=>({date:dayKey(d),value:toDisplay(analysis.days.get(dayKey(d))?.volume ?? 0,settings.unit)}))
  const goals=data.goals.filter(g=>!g.deleted_at)
  const recent=analysis.prs.slice().reverse().slice(0,15)
  return <>
    <PageTitle title="训练统计" description="查看每周、每月训练量、目标与个人纪录。" action={<button className="button" onClick={()=>navigate('body')}><Activity size={17}/>身体指标</button>}/>
    <div className="chips range"><button className="button chip" aria-pressed={range==='week'} onClick={()=>setRange('week')}>本周</button>
      <button className="button chip" aria-pressed={range==='month'} onClick={()=>setRange('month')}>本月</button><span className="muted">{start} — {end}</span></div>
    <div className="summary-grid"><Stat icon={<Weight size={18}/>} title="总容量" value={value(total)} unit={settings.unit}/>
      <Stat icon={<Dumbbell size={18}/>} title="训练频率" value={sessions.length} unit="次"/>
      <Stat icon={<Flame size={18}/>} title="连续训练" value={streak(analysis.days,today)} unit="天"/>
    </div>
    <div className="responsive-pair">
      <Trend title="每日训练容量" unit={settings.unit} data={chart}/>
      <Panel title="肌群容量分布">{total===0 ? <Empty title="此期间没有容量数据"/> : categories.map(category=>{
        const amount=sessions.flatMap(s=>s.groups).filter(g=>g.exercise.category===category).reduce((n,g)=>n+g.volume,0)
        return <div className="distribution" key={category}><span>{category}</span><div><i style={{width:(amount/total*100)+'%',background:muscleColors[category]}}/></div><b>{value(amount)}</b></div>
      })}</Panel>
    </div>
    <Panel title="训练目标" right={<button className="button small" onClick={()=>setCreate(true)}><Plus size={16}/>添加目标</button>}>
      {!goals.length && <Empty title="还没有目标"/>}
      {goals.map(goal=>{
        const exercise=data.exercises.find(e=>e.id===goal.exercise_id)
        const isWeight=goal.kind==='exercise_weight'
        const progress=isWeight ? Math.max(0,...analysis.prs.filter(p=>p.type==='weight' && p.exerciseId===goal.exercise_id).map(p=>p.value)) : weekly
        return <div className="goal-row" key={goal.id}><div className="goal-header"><Target size={18} className="accent"/><b>{isWeight?exercise?.name+' 目标重量':'每周训练次数'}</b>
          <span>{isWeight?value(progress)+' / '+value(goal.target)+' '+settings.unit:progress+' / '+goal.target+' 次'}</span>
          <button className="icon ghost delete" aria-label="删除目标" onClick={()=>setDeleting(goal)}><X size={18}/></button></div>
          <progress max={goal.target} value={progress} aria-label="目标进度"/></div>
      })}
    </Panel>
    <Panel title="最近 PR" right={<Trophy size={18} className="accent"/>}>{!recent.length && <Empty title="还没有个人纪录"/>}
      {recent.map((p,i)=><div className="data-line" key={i}><span>{data.exercises.find(e=>e.id===p.exerciseId)?.name ?? '全场训练'} · {prLabels[p.type]} <small>{p.date}</small></span>
        <b>{p.type==='reps' ? value(p.load ?? 0)+' '+settings.unit+' × '+p.value : value(p.value)+' '+settings.unit}</b></div>)}
    </Panel>
    {create && <GoalForm onClose={()=>setCreate(false)} />}
    {deleting && <Confirm title="删除目标？" message="删除后将从目标中移除。" onClose={()=>setDeleting(null)} onConfirm={async()=>{if(!await guard(()=>remove(db,'goals',deleting.id)))throw new Error('删除失败')}}/>}
  </>
}

function GoalForm({onClose}:{onClose:()=>void}) {
  const { db,data,settings,guard }=useLog()
  const exercises=data.exercises.filter(e=>!e.deleted_at)
  const [kind,setKind]=useState<Goal['kind']>('weekly_workouts')
  const [id,setId]=useState(exercises[0]?.id ?? '')
  const [target,setTarget]=useState(3)
  const [busy,setBusy]=useState(false)
  const weekly=kind==='weekly_workouts'
  async function save(e:FormEvent){
    e.preventDefault()
    if(busy || !weekly&&!id)return
    setBusy(true)
    const ok=await guard(()=>db.rows('goals').add({...fresh(db.userId),kind,exercise_id:weekly?null:id,target:weekly?target:fromDisplay(target,settings.unit)}),'目标已保存')
    setBusy(false)
    if(ok)onClose()
  }
  return <Modal title="添加训练目标" onClose={onClose}><form className="stack" onSubmit={e=>void save(e)}>
    <label>目标类型<select value={kind} onChange={e=>{const next=e.target.value as Goal['kind'];setKind(next);setTarget(next==='weekly_workouts'?3:60)}}>
      <option value="weekly_workouts">周训练次数</option><option value="exercise_weight">目标动作重量</option></select></label>
    {!weekly && <label>动作<select value={id} onChange={e=>setId(e.target.value)} required>{exercises.map(ex=> <option key={ex.id} value={ex.id}>{ex.name}</option>)}</select></label>}
    <label>目标值（{weekly?'次':settings.unit}）<Numeric label="目标值" value={target} min={1} max={weekly?99:toDisplay(10000,settings.unit)} integer={weekly} onChange={n=>setTarget(n ?? 1)}/></label>
    <button className="button primary" disabled={busy}>保存目标</button></form></Modal>
}
