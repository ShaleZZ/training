import { useState, type FormEvent } from 'react'
import { Copy, Dumbbell, LayoutTemplate, Pencil, Plus, Trash2 } from 'lucide-react'
import { useLog } from '../ctx'
import { draftSet, fresh, patch, previousSet, remove, weightAt } from '../lib/db'
import { fromDisplay, toDisplay } from '../lib/stats'
import type { Exercise, Template, TemplateItem, Workout, WorkoutSet } from '../types'
import { Confirm, Empty, Modal, Numeric, PageTitle, Panel } from '../components/ui'

export function Templates() {
  const { db,data,analysis,edit,selectedDate,guard }=useLog()
  const [form,setForm]=useState<Template|'new'|null>(null)
  const [deleting,setDeleting]=useState<Template|null>(null)
  const [date,setDate]=useState(selectedDate)
  const [busy,setBusy]=useState(false)
  const templates=data.templates.filter(t=>!t.deleted_at)
  const exercises=new Map(data.exercises.filter(e=>!e.deleted_at).map(e=>[e.id,e]))
  const items=(id:string)=>data.template_items.filter(i=>!i.deleted_at && i.template_id===id && exercises.has(i.exercise_id)).sort((a,b)=>a.position-b.position)
  const last=analysis.sessions.filter(s=>s.groups.some(g=>g.sets.some(set=>set.reps>0))).at(-1)
  async function apply(template?:Template) {
    if(busy || !date)return
    setBusy(true)
    const workout:Workout={...fresh(db.userId),date,duration_minutes:0,notes:''}
    const bodyweight=weightAt(data,date)
    let rows:WorkoutSet[]=[]
    if(template) {
      const number=new Map<string,number>()
      for(const item of items(template.id)){
        const exercise=exercises.get(item.exercise_id)!
        const prior=previousSet(data,workout,exercise.id)
        for(let j=0;j<item.sets;j++){
          const index=(number.get(exercise.id)??0)+1
          number.set(exercise.id,index)
          rows.push(draftSet(db,exercise,workout,index,bodyweight,{weight:item.weight ?? prior?.weight ?? 0,reps:item.reps}))
        }
      }
    } else if(last) {
      rows=last.groups.flatMap(group=>group.sets.map((set,i)=>draftSet(db,group.exercise,workout,i+1,bodyweight,set)))
    }
    const ok=await guard(()=>db.transaction('rw',db.rows('workouts'),db.rows('workout_sets'),async()=>{
      await db.rows('workouts').add(workout);await db.rows('workout_sets').bulkAdd(rows)
    }),template?'模板已套用':'已复制上次训练')
    setBusy(false)
    if(ok)edit(workout)
  }
  return <>
    <PageTitle title="训练模板" description="保存常用组合，按计划快速开始训练。"
      action={<button className="button primary" onClick={()=>setForm('new')}><Plus size={18}/>新建模板</button>}/>
    <Panel className="template-apply"><label>套用到<input type="date" min="0001-01-01" max="9999-12-31" value={date} onChange={e=>setDate(e.target.value)}/></label>
      <button className="button" disabled={!last || busy || !date} onClick={()=>void apply()}><Copy size={17}/>复制上次训练</button>
    </Panel>
    <div className="responsive-pair">
      {templates.map(t=><Panel key={t.id} title={t.name} right={<LayoutTemplate size={18} className="accent"/>}>
        {items(t.id).map(i=><div className="data-line" key={i.id}><span><Dumbbell size={15}/>{exercises.get(i.exercise_id)?.name}</span><b>{i.sets} × {i.reps}</b></div>)}
        <div className="group-actions"><button className="button primary" disabled={!items(t.id).length || busy || !date} onClick={()=>void apply(t)}>套用模板</button>
          <button className="icon ghost" aria-label={'编辑 '+t.name} onClick={()=>setForm(t)}><Pencil size={17}/></button>
          <button className="icon ghost delete" aria-label={'删除 '+t.name} onClick={()=>setDeleting(t)}><Trash2 size={17}/></button></div>
      </Panel>)}
    </div>
    {!templates.length && <Panel><Empty title="还没有模板"/></Panel>}
    {form && <TemplateForm current={form==='new'?undefined:form} exercises={[...exercises.values()]} onClose={()=>setForm(null)}/>}
    {deleting && <Confirm title="删除模板？" message="模板和其中的动作配置将同步移除。" onClose={()=>setDeleting(null)} onConfirm={()=>remove(db,'templates',deleting.id)}/>}
  </>
}

type ItemDraft={ id:string;exercise_id:string;sets:number;reps:number;weight:number|null }
function TemplateForm({current,exercises,onClose}:{current?:Template;exercises:Exercise[];onClose:()=>void}) {
  const { db,data,settings,guard,notify }=useLog()
  const [name,setName]=useState(current?.name ?? '')
  const [drafts,setDrafts]=useState<ItemDraft[]>(()=>data.template_items.filter(i=>!i.deleted_at && i.template_id===current?.id)
    .sort((a,b)=>a.position-b.position).map(i=>({id:i.id,exercise_id:i.exercise_id,sets:i.sets,reps:i.reps,weight:i.weight})))
  const [busy,setBusy]=useState(false)
  function update(id:string,change:Partial<ItemDraft>){setDrafts(rows=>rows.map(row=>row.id===id?{...row,...change}:row))}
  async function submit(e:FormEvent) {
    e.preventDefault()
    if(!name.trim() || busy)return
    if(!drafts.length){notify('至少添加一个动作');return}
    setBusy(true)
    const template=current ?? {...fresh(db.userId),name:name.trim()}
    const ok=await guard(()=>db.transaction('rw',db.rows('templates'),db.rows('template_items'),async()=>{
      if(current)await patch(db,'templates',current.id,{name:name.trim()})
      else await db.rows('templates').add(template)
      const existing=await db.rows('template_items').where('template_id').equals(template.id).toArray()
      for(const row of existing) if(!drafts.some(i=>i.id===row.id)) await patch(db,'template_items',row.id,{deleted_at:new Date().toISOString()})
      for(const [index,item] of drafts.entries()) {
        const fields={...item,template_id:template.id,position:index+1}
        if(existing.some(i=>i.id===item.id))await patch(db,'template_items',item.id,fields)
        else {
          const row:TemplateItem={...fresh(db.userId,item.id),...fields}
          await db.rows('template_items').add(row)
        }
      }
    }),'模板已保存')
    setBusy(false)
    if(ok)onClose()
  }
  return <Modal title={current?'编辑模板':'新建模板'} onClose={onClose}><form className="stack" onSubmit={e=>void submit(e)}>
    <label>模板名称<input required maxLength={80} value={name} onChange={e=>setName(e.target.value)}/></label>
    {drafts.map((item,i)=><div className="template-item" key={item.id}>
      <div className="template-edit-head"><label>动作 {i+1}<select value={item.exercise_id} onChange={e=>update(item.id,{exercise_id:e.target.value})}>
        {exercises.map(ex=><option value={ex.id} key={ex.id}>{ex.name}</option>)}</select></label>
        <button className="icon ghost delete" type="button" aria-label="移除此动作" onClick={()=>setDrafts(rows=>rows.filter(row=>row.id!==item.id))}><Trash2 size={17}/></button></div>
      <div className="field-triple">
        <label>组数<Numeric label="组数" min={1} max={50} integer value={item.sets} onChange={n=>update(item.id,{sets:n ?? 1})}/></label>
        <label>每组次数<Numeric label="每组次数" integer value={item.reps} onChange={n=>update(item.id,{reps:n ?? 0})}/></label>
        <label>重量 ({settings.unit})<Numeric label="模板重量" empty value={item.weight===null?null:+toDisplay(item.weight,settings.unit).toFixed(3)} max={toDisplay(10000,settings.unit)} onChange={n=>update(item.id,{weight:n===null?null:fromDisplay(n,settings.unit)})}/></label>
      </div>
    </div>)}
    <p className="muted">重量留空时，将带出该动作上次的重量。</p>
    <button type="button" className="button dashed" disabled={!exercises.length} onClick={()=>setDrafts(rows=>[...rows,{id:crypto.randomUUID(),exercise_id:exercises[0].id,sets:3,reps:8,weight:null}])}><Plus size={17}/>添加动作</button>
    <button className="button primary" disabled={busy}>保存模板</button></form></Modal>
}
