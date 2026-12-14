import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Empty, Panel } from './ui'

export function Trend({ title, data, unit }: {title:string;data:{date:string;value:number}[];unit:string}) {
  return <Panel title={title} className="trend">
    {data.length===0 ? <Empty title="还没有趋势数据"/> : <div className="chart" aria-label={title+'，单位 '+unit} role="img">
      <ResponsiveContainer width="100%" height={200} minWidth={0}>
        <LineChart data={data.map(row=>({...row,time:new Date(row.date+'T00:00:00Z').getTime()}))} margin={{top:10,right:14,bottom:0,left:0}}>
          <CartesianGrid stroke="var(--line)" vertical={false}/>
          <XAxis dataKey="time" type="number" domain={['dataMin','dataMax']} tickCount={4}
            tickFormatter={value=>new Date(value).toISOString().slice(5,10)} stroke="var(--muted)" fontSize={11}/>
          <YAxis width={44} stroke="var(--muted)" fontSize={11}/>
          <Tooltip labelFormatter={value=>new Date(value).toISOString().slice(0,10)} formatter={(v:number)=>[v.toLocaleString('zh-CN',{maximumFractionDigits:1})+' '+unit,title]}
            contentStyle={{background:'var(--panel)',border:'1px solid var(--line)',borderRadius:10,color:'var(--text)'}}/>
          <Line type="monotone" dataKey="value" stroke="var(--accent)" strokeWidth={2} dot={data.length===1} isAnimationActive={false}/>
        </LineChart>
      </ResponsiveContainer>
    </div>}
  </Panel>
}

