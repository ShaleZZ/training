import { useState, type FormEvent } from 'react'
import { Activity, Plus, Ruler, Scale, Trash2, Pencil } from 'lucide-react'
import { useLog } from '../ctx'
import { fresh, patch, remove } from '../lib/db'
import { dayKey, fromDisplay, readable, toDisplay } from '../lib/stats'
import type { BodyMetric } from '../types'
import { Confirm, Empty, Modal, Numeric, PageTitle, Panel, Stat } from '../components/ui'
import { Trend } from '../components/Trend'

export function Body() {
  const {db,data,settings}=useLog()
  const [editing,setEditing]=useState<BodyMetric|'new'|null>(null)
  const [deleting,setDeleting]=useState<BodyMetric|null>(null)
  const rows=data.body_metrics.filter(m=>!m.deleted_at).sort((a,b)=>a.date.localeCompare(b.date)||a.updated_at.localeCompare(b.updated_at))
  const unit=settings.unit
  const lines=[
    {key:'weight',label:'体重',unit,icon:<Scale size={18}/>,convert:(n:number)=>toDisplay(n,unit)},
    {key:'body_fat',label:'体脂',unit:'%',icon:<Activity size={18}/>,convert:(n:number)=>n},
    {key:'waist_cm',label:'腰围',unit:'cm',icon:<Ruler size={18}/>,convert:(n:number)=>n},
  ] as const
  return <>
    <PageTitle title="身体指标" description="记录体重、体脂和腰围，查看变化趋势。" action={<button className="button primary" onClick={()=>setEditing('new')}><Plus size={18}/>记录指标</button>}/>
    <div className="summary-grid">{lines.map(l=>{
      const latest=rows.filter(m=>m[l.key]!==null).at(-1)
      return <Stat key={l.key} title={'最近'+l.label} value={latest?readable(l.convert(latest[l.key]!)):'—'} unit={l.unit} icon={l.icon}/>
    })}</div>
    <div className="responsive-pair">{lines.map(l=><Trend key={l.key} title={l.label+'趋势'} unit={l.unit}
      data={rows.flatMap(m=>m[l.key]===null?[]:[{date:m.date,value:l.convert(m[l.key]!)}])}/>)}</div>
    <Panel title="指标记录">
      {!rows.length && <Empty title="还没有身体指标"/>}{rows.slice().reverse().map(m=><div className="metrics-row" key={m.id}>
        <div><strong>{m.date}</strong><p>{m.weight===null?'':readable(toDisplay(m.weight,unit))+' '+unit+'  '}{m.body_fat===null?'':readable(m.body_fat)+'%  '}{m.waist_cm===null?'':readable(m.waist_cm)+' cm'}</p>{m.notes&&<small>{m.notes}</small>}</div>
        <button className="icon ghost" aria-label="编辑身体指标" onClick={()=>setEditing(m)}><Pencil size={17}/></button>
        <button className="icon ghost delete" aria-label="删除身体指标" onClick={()=>setDeleting(m)}><Trash2 size={17}/></button>
      </div>)}
    </Panel>
    {editing && <MetricForm current={editing==='new'?undefined:editing} onClose={()=>setEditing(null)}/>}
    {deleting && <Confirm title="删除这条身体指标？" message="删除后将从身体趋势中移除。" onClose={()=>setDeleting(null)} onConfirm={()=>remove(db,'body_metrics',deleting.id)}/>}
  </>
}

function MetricForm({current,onClose}:{current?:BodyMetric;onClose:()=>void}) {
  const {db,settings,guard,notify}=useLog()
  const [date,setDate]=useState(current?.date ?? dayKey())
  const [weight,setWeight]=useState<number|null>(current?.weight!=null?+toDisplay(current.weight,settings.unit).toFixed(3):null)
  const [fat,setFat]=useState(current?.body_fat ?? null)
  const [waist,setWaist]=useState(current?.waist_cm ?? null)
  const [notes,setNotes]=useState(current?.notes ?? '')
  const [busy,setBusy]=useState(false)
  async function submit(e:FormEvent) {
    e.preventDefault()
    if(busy)return
    if(weight===null && fat===null && waist===null){notify('请至少填写一项指标');return}
    setBusy(true)
    const fields={date,weight:weight===null?null:fromDisplay(weight,settings.unit),body_fat:fat,waist_cm:waist,notes}
    const ok=await guard(()=>current?patch(db,'body_metrics',current.id,fields):db.rows('body_metrics').add({...fresh(db.userId),...fields}),'身体指标已保存')
    setBusy(false)
    if(ok)onClose()
  }
  return <Modal title={current?'编辑身体指标':'记录身体指标'} onClose={onClose}><form className="stack" onSubmit={e=>void submit(e)}>
    <label>日期<input type="date" min="0001-01-01" max="9999-12-31" value={date} onChange={e=>setDate(e.target.value)} required/></label>
    <div className="field-triple">
      <label>体重 ({settings.unit})<Numeric label="体重" min={0.01} max={toDisplay(10000,settings.unit)} empty value={weight} onChange={setWeight}/></label>
      <label>体脂 (%)<Numeric label="体脂" max={100} empty value={fat} onChange={setFat}/></label>
      <label>腰围 (cm)<Numeric label="腰围" min={0.01} empty value={waist} onChange={setWaist}/></label>
    </div>
    <label>备注<textarea maxLength={4000} value={notes} onChange={e=>setNotes(e.target.value)}/></label>
    <button className="button primary" disabled={busy}>保存指标</button></form></Modal>
}
