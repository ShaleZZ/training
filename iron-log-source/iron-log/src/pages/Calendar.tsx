import { useState } from 'react'
import { addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameMonth, parseISO, startOfMonth, startOfWeek } from 'date-fns'
import { ChevronLeft, ChevronRight, Dumbbell, Plus, Trophy } from 'lucide-react'
import { useLog } from '../ctx'
import { fresh } from '../lib/db'
import { dayKey, readable, toDisplay } from '../lib/stats'
import { categories, muscleColors } from '../types'
import { Empty, PageTitle, Panel } from '../components/ui'

export function Calendar() {
  const { db,analysis,settings,selectedDate,setDate,edit,guard }=useLog()
  const [month,setMonth]=useState(()=>startOfMonth(parseISO(selectedDate)))
  const [active,setActive]=useState(selectedDate)
  const [busy,setBusy]=useState(false)
  const today=dayKey()
  const cells=eachDayOfInterval({start:startOfWeek(month,{weekStartsOn:1}),end:endOfWeek(endOfMonth(month),{weekStartsOn:1})})
  const sessions=analysis.sessions.filter(s=>s.workout.date===active)
  async function add() {
    if(busy) return
    setBusy(true)
    const row={...fresh(db.userId),date:active,duration_minutes:0,notes:''}
    if(await guard(()=>db.rows('workouts').add(row),'已创建训练')) edit(row)
    setBusy(false)
  }
  return <>
    <PageTitle title="训练日历" description="按日期浏览训练、容量和个人纪录。" action={<button className="button primary" disabled={busy} onClick={()=>void add()}><Plus size={18}/>补录训练</button>}/>
    <Panel className="calendar">
      <header className="calendar-head"><h2>{format(month,'yyyy年 M月')}</h2><div>
        <button className="icon" aria-label="上个月" onClick={()=>setMonth(addMonths(month,-1))}><ChevronLeft size={20}/></button>
        <button className="button" onClick={()=>{setMonth(startOfMonth(parseISO(today)));setActive(today);setDate(today)}}>今天</button>
        <button className="icon" aria-label="下个月" onClick={()=>setMonth(addMonths(month,1))}><ChevronRight size={20}/></button>
      </div></header>
      <div className="calendar-grid">
        {[...'一二三四五六日'].map(day=><div className="weekday" key={day}>周{day}</div>)}
        {cells.map(date=>{
          const key=dayKey(date)
          const day=analysis.days.get(key)
          const muscles=[...(day?.categories ?? [])]
          return <button key={key} aria-pressed={key===active} className={'date-cell '+(!isSameMonth(date,month)?'other-month ':'')+(key===today?'is-today':'')}
            aria-label={key+(day?'，'+muscles.join('、')+'，'+readable(toDisplay(day.volume,settings.unit))+' '+settings.unit+'，'+day.minutes+' 分钟'+(day.prs?'，有 PR':''):'')}
            onClick={()=>{setActive(key);setDate(key);if(!isSameMonth(date,month))setMonth(startOfMonth(date))}}>
            <div><span>{date.getDate()}</span>{!!day?.prs && <Trophy className="accent" size={13}/>}</div>
            {day && <><span className="calendar-dots">{muscles.map(m=><i key={m} style={{background:muscleColors[m]}}/>)}</span>
              <strong>{readable(toDisplay(day.volume,settings.unit),0)} <span>{settings.unit}</span></strong><small>{day.minutes} 分</small></>}
          </button>
        })}
      </div>
      <div className="legend">{categories.map(m=><span key={m}><i style={{background:muscleColors[m]}}/>{m}</span>)}</div>
    </Panel>
    <Panel title={format(parseISO(active),'M月d日')+' · 训练详情'}>
      {!sessions.length && <Empty title="当天还没有训练" action={<button className="button" disabled={busy} onClick={()=>void add()}><Plus size={17}/>补录</button>}/>}
      {sessions.map((s,i)=><button className="quick-link" key={s.workout.id} onClick={()=>edit(s.workout)}>
        <span className="tool-ico"><Dumbbell size={18}/></span><span><b>训练 {i+1}{s.prs.length>0?' · PR':''}</b><small>{s.groups.map(g=>g.exercise.name).join('、') || '待添加动作'} · {s.workout.duration_minutes} 分钟 · {readable(toDisplay(s.volume,settings.unit))} {settings.unit}</small></span><ChevronRight size={18}/>
      </button>)}
    </Panel>
  </>
}
