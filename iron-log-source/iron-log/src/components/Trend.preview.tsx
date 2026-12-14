import { readable } from '../lib/stats'
import { Empty, Panel } from './ui'

export function Trend({title,data,unit}:{title:string;data:{date:string;value:number}[];unit:string}) {
  if(!data.length) return <Panel title={title}><Empty title="还没有趋势数据"/></Panel>
  const maximum=Math.max(1,...data.map(row=>row.value))
  const times=data.map(row=>new Date(row.date+'T00:00:00Z').getTime())
  const span=times.at(-1)!-times[0]
  const positions=data.map((row,index)=>({
    x:span ? 48+(times[index]-times[0])/span*256 : 176,
    y:153-row.value/maximum*122,
  }))
  return <Panel title={title}>
    <svg className="chart" viewBox="0 0 320 190" role="img" aria-label={title+' · '+unit}>
      {[0,0.5,1].map(tick=><g key={tick}>
        <line x1="47" x2="306" y1={153-tick*122} y2={153-tick*122} stroke="var(--line)"/>
        <text x="42" y={157-tick*122} textAnchor="end" fill="var(--muted)" fontSize="11">{readable(maximum*tick,0)}</text>
      </g>)}
      <polyline points={positions.map(p=>p.x+','+p.y).join(' ')} fill="none" stroke="var(--accent)" strokeWidth="2"/>
      {positions.map((p,index)=><circle cx={p.x} cy={p.y} r="3" fill="var(--accent)" key={index}><title>{data[index].date+' · '+readable(data[index].value)+' '+unit}</title></circle>)}
      <text x="47" y="175" fill="var(--muted)" fontSize="11">{data[0].date.slice(5)}</text>
      {data.at(-1)!.date!==data[0].date && <text x="305" y="175" textAnchor="end" fill="var(--muted)" fontSize="11">{data.at(-1)!.date.slice(5)}</text>}
    </svg>
  </Panel>
}
