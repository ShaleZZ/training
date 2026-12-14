import { useEffect, useState } from 'react'
import { addDays, format, parseISO } from 'date-fns'
import { zhCN } from 'date-fns/locale'
import { ArrowRight, CalendarDays, ChevronDown, ChevronRight, Clock3, Copy, Dumbbell, Flame, Layers3, LayoutTemplate, Minus, Plus, RotateCcw, Search, Timer, Trash2, Weight } from 'lucide-react'
import { useLog } from '../ctx'
import { draftSet, fresh, patch, previousSet, remove, weightAt } from '../lib/db'
import { byDate, dayKey, effectiveLoad, fromDisplay, period, readable, toDisplay } from '../lib/stats'
import { muscleColors, setLabels, type Exercise, type SetType, type Workout, type WorkoutSet } from '../types'
import { Confirm, Empty, Modal, Numeric, Panel, Stat } from '../components/ui'

const shown = (n:number) => +n.toFixed(3)

export function Today() {
  const log = useLog()
  const { db,data,analysis,settings,selectedDate,selected,edit,navigate,demo } = log
  const [add,setAdd] = useState(false)
  const [start,setStart] = useState(false)
  const [search,setSearch] = useState('')
  const [newDate,setNewDate] = useState(selectedDate)
  const [deletion,setDeletion] = useState<{table:'workouts'|'workout_sets';id:string}|null>(null)
  const [pending,setPending] = useState(false)
  const today = dayKey()
  const daySessions = analysis.sessions.filter(row=>row.workout.date===selectedDate).sort((a,b)=>byDate(b.workout,a.workout))
  const active = daySessions.find(row=>row.workout.id===selected) ?? daySessions[0]
  const workout = active?.workout
  const [weekStart,weekEnd] = period(today,'week')
  const week = analysis.sessions.filter(s=>s.workout.date>=weekStart && s.workout.date<=weekEnd && s.groups.some(g=>g.sets.some(set=>set.reps>0)))
  const weekly = data.goals.filter(g=>!g.deleted_at && g.kind==='weekly_workouts').sort((a,b)=>b.updated_at.localeCompare(a.updated_at))[0]
  const bars = Array.from({length:7},(_,index)=>{
    const date=dayKey(addDays(parseISO(weekStart),index))
    return analysis.days.get(date)?.volume ?? 0
  })
  const recent = new Set(analysis.sessions.slice().reverse().flatMap(session=>session.groups.map(group=>group.exercise.id)).slice(0,8))
  const exercises = data.exercises.filter(e=>!e.deleted_at && [e.name,e.category,e.equipment].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a,b)=>Number(recent.has(b.id))-Number(recent.has(a.id)))
  const sets = active?.groups.flatMap(g=>g.sets) ?? []
  async function startWorkout() {
    if (!newDate || pending) return
    setPending(true)
    const row:Workout={...fresh(db.userId),date:newDate,duration_minutes:0,notes:''}
    const ok=await log.guard(()=>db.rows('workouts').add(row),'已创建训练')
    setPending(false)
    if(ok){edit(row);setStart(false)}
  }
  function openStart(){setNewDate(selectedDate);setStart(true)}
  async function addSet(exercise:Exercise, copy?:WorkoutSet) {
    if(!workout) return
    const success=await log.guard(()=>db.transaction('rw',db.rows('workout_sets'),async()=>{
      const existing=await db.rows('workout_sets').where('workout_id').equals(workout.id).toArray()
      const group=existing.filter(s=>s.exercise_id===exercise.id)
      const last=previousSet(data,workout,exercise.id)
      const prefs=copy ?? (last ? {weight:last.weight,reps:last.reps} : undefined)
      const next=draftSet(db,exercise,workout,Math.max(0,...group.map(s=>s.set_number))+1,weightAt(data,workout.date),prefs)
      await db.rows('workout_sets').add(next)
    }),copy?'已复制上组':undefined)
    if(success){setAdd(false); if(copy) log.setRestEnd(Date.now()+settings.rest_seconds*1000)}
  }
  return <>
    <section className="hero">
      <div className="hero-copy">
        <span className="hero-date"><CalendarDays size={15}/>{format(parseISO(selectedDate),'yyyy年M月d日 · EEEE',{locale:zhCN})}</span>
        <h1>{selectedDate===today ? '今日训练' : '训练记录'}</h1>
        <p>{selectedDate===today ? '记录每一组，跟踪每一次进步。' : '查看、编辑或补录当天的训练。'}</p>
        <button className="button primary" onClick={openStart}><Plus size={19}/>新增训练</button>
      </div>
    </section>
    <div className="summary-grid">
      <Stat icon={<Weight size={18}/>} title="训练容量" value={readable(toDisplay(active?.volume ?? 0,settings.unit))} unit={settings.unit} note="计入容量的训练组"/>
      <Stat icon={<Clock3 size={18}/>} title="训练时长" value={workout?.duration_minutes ?? 0} unit="分钟" note="当前训练"/>
      <Stat icon={<Layers3 size={18}/>} title="动作 / 组数" value={String(active?.groups.length ?? 0)+' / '+sets.length} unit="组" note="含热身与其他组类型"/>
    </div>
    <div className="today-grid">
      <section className="record-column">
        <div className="section-head"><h2>训练记录</h2>{workout && <button className="button small" onClick={()=>{setSearch('');setAdd(true)}}><Plus size={17}/>添加动作</button>}</div>
        {daySessions.length>1 && <label className="select-session">查看训练<select value={workout?.id ?? ''} onChange={e=>{const row=daySessions.find(s=>s.workout.id===e.target.value);if(row)edit(row.workout)}}>
          {daySessions.slice().reverse().map((s,i)=><option value={s.workout.id} key={s.workout.id}>训练 {i+1} · {s.groups.length} 个动作</option>)}
        </select></label>}
        {!workout && <Panel><Empty title="当天还没有训练记录" description="选择日期新增一条记录，或从模板开始。" action={<button className="button primary" onClick={openStart}><Plus size={17}/>新增训练</button>}/></Panel>}
        {workout && <>
          {active.groups.map((group)=>{
            const last=previousSet(data,workout,group.exercise.id)
            const previousWorkout=data.workouts.find(w=>w.id===last?.workout_id)
            const previousLoad=last ? effectiveLoad(last,group.exercise) : 0
            return <Panel key={group.exercise.id} className="exercise-card">
              <header className="exercise-head">
                <span className="exercise-icon"><Dumbbell size={20}/></span>
                <div className="exercise-title"><button className="text-button" onClick={()=>log.goExercise(group.exercise.id)}>{group.exercise.name}<ChevronRight size={15}/></button>
                  <div className="exercise-meta"><span style={{color:muscleColors[group.exercise.category]}}>{group.exercise.category}</span><i/> <span>{group.exercise.equipment}</span></div>
                </div><div className="group-volume"><strong>{readable(toDisplay(group.volume,settings.unit))} <small>{settings.unit}</small></strong><span>动作容量</span></div>
              </header>
              <div className="last-set"><RotateCcw size={14}/>{last ? <span>上次{previousWorkout ? ' · '+previousWorkout.date.slice(5).replace('-','/') : ''} <b>{previousLoad>0 ? readable(toDisplay(previousLoad,settings.unit))+' '+settings.unit+' × ' : ''}{last.reps} 次</b></span> : '暂无上次数据'}</div>
              <div className={'set-table '+(settings.show_rpe?'has-rpe':'')}>
                <div className="set-grid table-head"><span>组</span><span>类型</span><span>重量 ({settings.unit})</span><span>次数</span>{settings.show_rpe && <span>RPE</span>}<span/></div>
                {group.sets.map((set,i)=><SetRow key={set.id} index={i+1} set={set} exercise={group.exercise} onDelete={()=>setDeletion({table:'workout_sets',id:set.id})}/>)}
              </div>
              <div className="group-actions"><button className="button dashed" onClick={()=>void addSet(group.exercise)}><Plus size={17}/>添加一组</button>
                <button className="button ghost" onClick={()=>void addSet(group.exercise,group.sets.at(-1))}><Copy size={16}/>复制上组</button><button className="icon ghost" title="开始休息计时" aria-label="开始休息计时" onClick={()=>{log.setRestEnd(Date.now()+settings.rest_seconds*1000);log.notify('组间休息已开始')}}><Timer size={18}/></button></div>
            </Panel>
          })}
          {active.groups.length===0 && <Panel><Empty title="训练已创建" description="添加第一个动作开始记录。" action={<button className="button" onClick={()=>{setSearch('');setAdd(true)}}><Plus size={17}/>添加动作</button>}/></Panel>}
          <Panel title="训练信息" right={<button className="icon ghost delete" aria-label="删除训练" onClick={()=>setDeletion({table:'workouts',id:workout.id})}><Trash2 size={17}/></button>}>
            <div className="field-pair"><label>训练日期<input type="date" min="0001-01-01" max="9999-12-31" value={workout.date} onChange={e=>{
              const date=e.target.value
              if(date) void log.guard(async()=>{await patch(db,'workouts',workout.id,{date});edit({...workout,date})})
            }}/></label><label>时长（分钟）<Numeric label="训练时长" value={workout.duration_minutes} max={1440} integer onChange={n=>void log.guard(()=>patch(db,'workouts',workout.id,{duration_minutes:n ?? 0}))}/></label></div>
            <label key={workout.id} className="mt-3">训练备注<textarea defaultValue={workout.notes} maxLength={4000} placeholder="记录感受、状态或下次计划" onChange={e=>void log.guard(()=>patch(db,'workouts',workout.id,{notes:e.target.value}))}/></label>
          </Panel>
        </>}
      </section>
      <aside className="right-column">
        <div className="section-head side-head"><h2>训练工具</h2></div>
        <RestTimer/>
        <Panel title="快捷入口" className="quick-panel">
          <button className="quick-link" onClick={()=>navigate('templates')}><span className="tool-ico"><LayoutTemplate size={18}/></span><span><b>训练模板</b><small>套用常用训练计划</small></span><ChevronRight size={17}/></button>
          <button className="quick-link" onClick={()=>navigate('calendar')}><span className="tool-ico"><CalendarDays size={18}/></span><span><b>查看日历</b><small>浏览历史训练与补录</small></span><ChevronRight size={17}/></button>
        </Panel>
        <Panel title="本周训练" right={<Flame size={19} className="accent"/>} className="week-widget">
          <div className="week-value"><strong>{week.length}</strong><span>{weekly ? ' / '+weekly.target : ''} 次训练</span></div>
          <div className="mini-bars" aria-label="本周每天的训练容量">{bars.map((amount,i)=><div key={i}><span><i style={{height:(amount ? Math.max(16,amount/Math.max(...bars)*100) : 8)+'%'}} className={amount?'filled':''}/></span><small>{'一二三四五六日'[i]}</small></div>)}</div>
          <button className="text-button muted" onClick={()=>navigate('stats')}>查看训练统计 <ArrowRight size={15}/></button>
        </Panel>
        {demo && <small className="demo-note">示例数据独立保存，可直接编辑试用。</small>}
      </aside>
    </div>
    {start && <Modal title="新增训练" onClose={()=>setStart(false)}>
      <form className="stack" onSubmit={e=>{e.preventDefault();void startWorkout()}}><label>训练日期<input type="date" min="0001-01-01" max="9999-12-31" required value={newDate} onChange={e=>setNewDate(e.target.value)}/></label>
        <button className="button primary" disabled={pending}><Plus size={18}/>创建训练</button>
      </form>
    </Modal>}
    {add && <Modal title="添加动作" onClose={()=>setAdd(false)}>
      <label className="search"><Search size={19}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="搜索动作、肌群或器械" aria-label="搜索动作"/></label>
      {!search && recent.size>0 && <p className="muted mt-3">最近使用的动作排在前面</p>}
      <div className="picker-list">{exercises.map(e=><button className="quick-link" key={e.id} onClick={()=>void addSet(e)}>
        <span className="tool-ico"><Dumbbell size={18}/></span><span><b>{e.name}</b><small>{e.category} · {e.equipment}</small></span><Plus size={18}/>
      </button>)}</div>
      {exercises.length===0 && <Empty title="没有匹配的动作" action={<button className="button" onClick={()=>navigate('exercises')}>前往动作库</button>}/>}
    </Modal>}
    {deletion && <Confirm title={deletion.table==='workouts'?'删除这次训练？':'删除这一组？'} message="确认后将从记录和统计中移除，并同步删除标记。"
      onClose={()=>setDeletion(null)} onConfirm={()=>remove(db,deletion.table,deletion.id)}/>}
  </>
}

function SetRow({set,exercise,index,onDelete}:{set:WorkoutSet;exercise:Exercise;index:number;onDelete:()=>void}) {
  const {db,settings,guard}=useLog()
  const [details,setDetails]=useState(false)
  const save=(delta:Partial<WorkoutSet>)=>void guard(()=>patch(db,'workout_sets',set.id,delta))
  const amount=shown(toDisplay(set.weight,settings.unit))
  const change=(value:number)=>save({weight:Math.min(10000,fromDisplay(Math.max(0,value),settings.unit))})
  const step=settings.unit==='kg'?2.5:5
  const adjust=(delta:number)=>void guard(()=>patch(db,'workout_sets',set.id,row=>({
    weight:Math.min(10000,fromDisplay(Math.max(0,toDisplay(row.weight,settings.unit)+delta),settings.unit)),
  })))
  return <>
    <div className="set-grid set-row">
      <span className={'set-index '+(set.set_type==='warmup'?'warm':'')}>{index}</span>
      <div className={'type-select '+(set.set_type==='warmup'?'warm':'')}>
        <select aria-label={'第 '+index+' 组类型'} value={set.set_type} onChange={e=>{const set_type=e.target.value as SetType;save({set_type,count_volume:set_type!=='warmup'})}}>
          {Object.entries(setLabels).map(([id,label])=><option key={id} value={id}>{label}</option>)}
        </select><ChevronDown size={12}/>
      </div>
      {exercise.equipment==='自重' ? <button className="button ghost self-load" aria-label="修改自重组体重" onClick={()=>setDetails(v=>!v)}>{set.bodyweight_kg && set.bodyweight_factor_snapshot ? readable(toDisplay(effectiveLoad(set,exercise),settings.unit)) : '自重'}</button> :
        <div className="weight-input"><button aria-label={'重量减 '+step} onClick={()=>adjust(-step)}><Minus size={14}/></button>
          <Numeric value={amount} label={'第 '+index+' 组重量'} max={toDisplay(10000,settings.unit)} onChange={v=>change(v ?? 0)}/>
          <button aria-label={'重量加 '+step} onClick={()=>adjust(step)}><Plus size={14}/></button></div>}
      <Numeric label={'第 '+index+' 组次数'} value={set.reps} integer onChange={v=>save({reps:v ?? 0})}/>
      {settings.show_rpe && <Numeric label={'第 '+index+' 组 RPE'} max={10} empty value={set.rpe} onChange={v=>save({rpe:v})}/>}
      <button className="icon ghost row-more" aria-label={'第 '+index+' 组更多'} aria-expanded={details} onClick={()=>setDetails(v=>!v)}><ChevronDown size={17}/></button>
    </div>
    {details && <div className="set-details">
      <label className="check"><input type="checkbox" checked={set.count_volume} onChange={e=>save({count_volume:e.target.checked})}/>计入容量</label>
      {settings.show_rpe && <label>RIR<Numeric label="RIR" max={100} empty value={set.rir} onChange={v=>save({rir:v})}/></label>}
      {exercise.equipment==='自重' && <label>体重 ({settings.unit})<Numeric label="记录体重" empty value={set.bodyweight_kg===null?null:shown(toDisplay(set.bodyweight_kg,settings.unit))}
        max={toDisplay(10000,settings.unit)} onChange={value=>save({bodyweight_kg:value===null ? null : fromDisplay(value,settings.unit)})}/></label>}
      <button className="icon ghost delete" aria-label="删除该组" onClick={onDelete}><Trash2 size={17}/></button>
    </div>}
  </>
}

function RestTimer() {
  const {restEnd,setRestEnd,settings}=useLog()
  const [now,setNow]=useState(Date.now)
  useEffect(()=>{
    if (!restEnd) return
    setNow(Date.now())
    const id=window.setInterval(()=>setNow(Date.now()),250)
    return ()=>window.clearInterval(id)
  },[restEnd])
  const seconds=restEnd ? Math.max(0,Math.ceil((restEnd-now)/1000)) : settings.rest_seconds
  const time=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0')
  return <Panel title="组间休息" right={<Timer size={19} className="accent"/>} className="timer-panel">
    <div className="timer-digits">{time}</div><p className="muted">{restEnd ? seconds ? '计时中' : '休息结束' : '休息倒计时'}</p>
    <div className="timer-actions"><button className="button timer-start" onClick={()=>{const time=Date.now();setNow(time);setRestEnd(time+settings.rest_seconds*1000)}}>
      {restEnd && seconds ? '重新计时' : '开始计时'}</button><button className="icon" aria-label="重置计时" onClick={()=>setRestEnd(null)}><RotateCcw size={17}/></button></div>
  </Panel>
}
