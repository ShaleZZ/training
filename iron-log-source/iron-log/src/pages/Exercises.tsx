import { useState, type FormEvent } from 'react'
import { ArrowLeft, ChevronRight, Dumbbell, Pencil, Plus, Search, Trophy, Weight, TrendingUp } from 'lucide-react'
import { useLog } from '../ctx'
import { fresh, patch } from '../lib/db'
import { effectiveLoad, prLabels, readable, toDisplay } from '../lib/stats'
import { categories, equipment, muscleColors, setLabels, type Category, type Equipment, type Exercise } from '../types'
import { Empty, Modal, Numeric, PageTitle, Panel, Stat } from '../components/ui'
import { Trend } from '../components/Trend'

export function Exercises() {
  const log=useLog()
  const {data,exerciseId}=log
  const [closed,setClosed]=useState<string|null>(null)
  const [search,setSearch]=useState('')
  const [category,setCategory]=useState<Category|'全部'>('全部')
  const [form,setForm]=useState<'new'|Exercise|null>(null)
  const current=data.exercises.find(e=>e.id===exerciseId && !e.deleted_at && e.id!==closed)
  const list=data.exercises.filter(e=>!e.deleted_at && (category==='全部'||e.category===category) &&
    [e.name,e.equipment,e.category].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
  return <>
    {current ? <Detail exercise={current} onBack={()=>setClosed(current.id)} onEdit={()=>setForm(current)}/> :
    <>
      <PageTitle title="动作库" description="查找动作并查看个人训练历史。" action={<button className="button primary" onClick={()=>setForm('new')}><Plus size={18}/>自定义动作</button>}/>
      <Panel>
        <label className="search"><Search size={19}/><input aria-label="搜索动作" placeholder="搜索动作、肌群或器械" value={search} onChange={e=>setSearch(e.target.value)}/></label>
        <div className="chips">{(['全部',...categories] as const).map(c=><button key={c} className="button chip" aria-pressed={category===c} onClick={()=>setCategory(c)}>{c}</button>)}</div>
        {list.length===0 && <Empty title="没有匹配的动作"/>}
        <div className="exercise-library">{list.map(e=><button key={e.id} className="quick-link" onClick={()=>{setClosed(null);log.goExercise(e.id)}}>
          <span className="tool-ico" style={{color:muscleColors[e.category]}}><Dumbbell size={19}/></span>
          <span><b>{e.name}</b><small>{e.category} · {e.equipment}{e.bodyweight_factor ? ' · 体重系数 '+e.bodyweight_factor : ''}</small></span><ChevronRight size={17}/>
        </button>)}</div>
      </Panel>
    </>}
    {form && <ExerciseForm current={form==='new'?undefined:form} onClose={()=>setForm(null)}/>}
  </>
}

function ExerciseForm({current,onClose}:{current?:Exercise;onClose:()=>void}) {
  const {db,data,guard,notify}=useLog()
  const [name,setName]=useState(current?.name ?? '')
  const [category,setCategory]=useState<Category>(current?.category ?? '胸')
  const [gear,setGear]=useState<Equipment>(current?.equipment ?? '杠铃')
  const [factor,setFactor]=useState<number|null>(current?.bodyweight_factor ?? null)
  const [busy,setBusy]=useState(false)
  async function save(e: FormEvent) {
    e.preventDefault()
    const clean=name.trim()
    if(!clean || busy) return
    if(data.exercises.some(row=>!row.deleted_at && row.id!==current?.id && row.name.toLowerCase()===clean.toLowerCase())) {notify('同名动作已存在');return}
    setBusy(true)
    const change={name:clean,category,equipment:gear,bodyweight_factor:gear==='自重'?factor:null}
    const ok=await guard(()=>current?patch(db,'exercises',current.id,change):db.rows('exercises').add({...fresh(db.userId),...change}),'动作已保存')
    setBusy(false)
    if(ok)onClose()
  }
  return <Modal title={current?'编辑动作':'自定义动作'} onClose={onClose}>
    <form className="stack" onSubmit={e=>void save(e)}>
      <label>动作名称<input value={name} onChange={e=>setName(e.target.value)} maxLength={80} required/></label>
      <div className="field-pair"><label>肌群<select value={category} onChange={e=>setCategory(e.target.value as Category)}>{categories.map(c=><option key={c}>{c}</option>)}</select></label>
        <label>器械<select value={gear} disabled={!!current && data.workout_sets.some(s=>s.exercise_id===current.id)} onChange={e=>setGear(e.target.value as Equipment)}>{equipment.map(c=><option key={c}>{c}</option>)}</select></label></div>
      {gear==='自重' && <label>体重系数（可留空，仅统计次数）<Numeric label="体重系数" value={factor} min={0.001} max={5} empty onChange={setFactor}/></label>}
      <button className="button primary" disabled={busy}>保存动作</button>
    </form>
  </Modal>
}

function Detail({exercise,onBack,onEdit}:{exercise:Exercise;onBack:()=>void;onEdit:()=>void}) {
  const {analysis,settings,edit}=useLog()
  const history=analysis.sessions.flatMap(s=>s.groups.filter(g=>g.exercise.id===exercise.id && g.sets.some(set=>set.reps>0)).map(g=>({ ...g,workout:s.workout })))
  const repRecords=new Map<string,{load:number;reps:number;date:string}>()
  for (const item of history) for(const set of item.sets) {
    if(!set.count_volume || !set.reps) continue
    const load=effectiveLoad(set,exercise)
    const key=load.toFixed(6)
    if(set.reps>(repRecords.get(key)?.reps ?? 0)) repRecords.set(key,{load,reps:set.reps,date:item.workout.date})
  }
  const unit=settings.unit
  const value=(n:number)=>readable(toDisplay(n,unit))
  const prs=analysis.prs.filter(p=>p.exerciseId===exercise.id).slice().reverse()
  const max=Math.max(0,...history.map(h=>h.max))
  const e1rm=Math.max(0,...history.map(h=>h.e1rm))
  return <>
    <button className="button ghost back" onClick={onBack}><ArrowLeft size={18}/>动作库</button>
    <PageTitle title={exercise.name} description={exercise.category+' · '+exercise.equipment}
      action={<button className="button" onClick={onEdit}><Pencil size={17}/>编辑动作</button>}/>
    <div className="summary-grid">
      <Stat icon={<Weight size={18}/>} title="最高重量" value={max ? value(max) : '—'} unit={unit}/>
      <Stat icon={<TrendingUp size={18}/>} title="最高估算 1RM" value={e1rm ? value(e1rm) : '—'} unit={unit} note="Epley 公式 · 仅作趋势参考"/>
      <Stat icon={<Trophy size={18}/>} title="动作 PR" value={prs.length} unit="条"/>
    </div>
    <div className="responsive-pair">
      <Trend title="估算 1RM 趋势" unit={unit} data={history.filter(h=>h.e1rm>0).map(h=>({date:h.workout.date,value:toDisplay(h.e1rm,unit)}))}/>
      <Trend title="动作容量趋势" unit={unit} data={history.map(h=>({date:h.workout.date,value:toDisplay(h.volume,unit)}))}/>
    </div>
    <div className="responsive-pair">
      <Panel title="同重量最多次数">{repRecords.size ? [...repRecords.values()].sort((a,b)=>b.load-a.load).map(row=>
        <div className="data-line" key={row.load.toFixed(6)}><span>{row.load ? value(row.load)+' '+unit : '零负重'} <small>{row.date}</small></span><b>{row.reps} 次</b></div>) : <Empty title="还没有次数纪录"/>}</Panel>
      <Panel title="个人纪录">{prs.length ? prs.map((p,i)=><div className="data-line" key={i}><span>{prLabels[p.type]} <small>{p.date}</small></span><b>{p.type==='reps' ? value(p.load ?? 0)+' '+unit+' × '+p.value : value(p.value)+' '+unit}</b></div>) : <Empty title="还没有个人纪录"/>}</Panel>
    </div>
    <Panel title="动作历史">{!history.length && <Empty title="还没有训练记录"/>}
      {history.slice().reverse().map(h=><details key={h.workout.id} className="history-item"><summary>{h.workout.date} · {h.sets.length} 组 · {value(h.volume)} {unit}</summary>
        {h.sets.map(s=><div className="data-line" key={s.id}><span>{setLabels[s.set_type]} · {value(effectiveLoad(s,exercise))} {unit} × {s.reps} 次</span><small>{settings.show_rpe && s.rpe!==null ? 'RPE '+s.rpe : ''}</small></div>)}
        <button className="button ghost" onClick={()=>edit(h.workout)}>编辑这次训练 <ChevronRight size={16}/></button>
      </details>)}
    </Panel>
  </>
}
