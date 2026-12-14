import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Activity, BarChart3, CalendarDays, ChevronRight, CircleHelp, ClipboardList, Dumbbell, LayoutTemplate, LockKeyhole, Menu, Settings2, Timer, WifiOff, X } from 'lucide-react'
import type { Session } from '@supabase/supabase-js'
import { IDBKeyRange as PreviewRange, indexedDB as previewDB } from 'fake-indexeddb'
import { LogDB, demoUser, guest, seed, settingsId } from './lib/db'
import { analyze, dayKey } from './lib/stats'
import { cloud, cloudMessage, sync } from './lib/supabase'
import { checkPin, storedPin } from './lib/pin'
import { Context } from './ctx'
import { defaultSettings, type Page, type Workout } from './types'
import { ErrorBox } from './components/ui'
import { Today } from './pages/Today'
import { Calendar } from './pages/Calendar'
import { Exercises } from './pages/Exercises'
import { Stats } from './pages/Stats'
import { Settings } from './pages/Settings'
import { Templates } from './pages/Templates'
import { Body } from './pages/Body'

const inline = import.meta.env.MODE === 'codex'
const demoParam = new URLSearchParams(location.search).get('demo')
const demo = inline || (demoParam === '1' || (demoParam === null && import.meta.env.DEV && !cloud))
const entries = [
  { id:'today', label:'今日', full:'今日训练', icon:Dumbbell },
  { id:'calendar', label:'日历', full:'训练日历', icon:CalendarDays },
  { id:'exercises', label:'动作', full:'动作库', icon:ClipboardList },
  { id:'stats', label:'统计', full:'训练统计', icon:BarChart3 },
  { id:'settings', label:'设置', full:'设置', icon:Settings2 },
  { id:'templates', label:'模板', full:'训练模板', icon:LayoutTemplate },
  { id:'body', label:'身体', full:'身体指标', icon:Activity },
] as const

export function App() {
  const [session,setSession] = useState<Session|null>(null)
  const [ready,setReady] = useState(demo || !cloud)
  const [authError,setAuthError] = useState('')
  const [locked,setLocked] = useState(!inline && !!storedPin())
  const [pin,setPin] = useState('')
  const [error,setError] = useState('')
  const [checking,setChecking] = useState(false)
  useEffect(()=>{
    if (demo || !cloud) return
    const { data:{subscription} } = cloud.auth.onAuthStateChange((_event,value)=>{
      setSession(value);setReady(true)
    })
    cloud.auth.getSession().then(({error})=>{ if(error) setAuthError(cloudMessage(error));setReady(true) },()=>setReady(true))
    return ()=>subscription.unsubscribe()
  },[])
  async function unlock(event: FormEvent) {
    event.preventDefault();setChecking(true);setError('')
    try {
      if (!await checkPin(pin)) setError('PIN 不正确')
      else {setLocked(false);setPin('')}
    } catch (failure) {setError(cloudMessage(failure))}
    finally {setChecking(false)}
  }
  if (locked) return <main className="lock-screen"><form className="panel stack" onSubmit={unlock}>
    <div className="brand-mark"><Dumbbell size={23}/></div><h1>解锁力记</h1><label>设备 PIN<input type="password" inputMode="numeric" value={pin} onChange={e=>setPin(e.target.value)} maxLength={8} required /></label>
    {error && <ErrorBox text={error}/>}<button className="button primary" disabled={checking}>{checking ? '验证中…' : '解锁'}</button>
  </form></main>
  if (!ready) return <div className="loading" role="status">正在加载工作区…</div>
  const user = demo ? demoUser : session?.user.id ?? guest
  return <Workspace key={user} user={user} session={session} authError={authError} lock={()=>setLocked(true)}/>
}

function Workspace({user,session,authError,lock}:{user:string;session:Session|null;authError:string;lock:()=>void}) {
  const db = useMemo(()=>new LogDB(user,inline ? '-inline' : '', inline ? {indexedDB:previewDB,IDBKeyRange:PreviewRange} : undefined),[user])
  const [dbState,setDbState] = useState<'loading'|'ready'|'failed'>('loading')
  const [online,setOnline] = useState(navigator.onLine)
  const [page,setPage] = useState<Page>('today')
  const [selected,setSelected] = useState<string|null>(null)
  const [exerciseId,setExercise] = useState<string|null>(null)
  const [selectedDate,setDate] = useState(dayKey)
  const [toast,setToast] = useState('')
  const [noticeKey,bumpNotice] = useState(0)
  const [mobileMenu,setMenu] = useState(false)
  const [syncStatus,setSync] = useState('等待同步')
  const [request,bumpSync] = useState(0)
  const busy = useRef(false)
  const [restEnd,setRestEnd] = useState<number|null>(null)
  const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & {standalone?:boolean}).standalone === true
  useEffect(()=>{
    let live=true
    seed(db,demo).then(()=>{if(live)setDbState('ready')},()=>{if(live)setDbState('failed')})
    return ()=>{live=false}
  },[db])
  useEffect(()=>{
    const update=()=>setOnline(navigator.onLine)
    window.addEventListener('online',update)
    window.addEventListener('offline',update)
    return ()=>{window.removeEventListener('online',update);window.removeEventListener('offline',update)}
  },[])
  useEffect(()=>{
    if (!toast) return
    const id=window.setTimeout(()=>setToast(''),3200)
    return ()=>window.clearTimeout(id)
  },[toast,noticeKey])
  const data=useLiveQuery(()=>dbState==='ready' ? db.snapshot() : undefined,[db,dbState])
  const analysis=useMemo(()=>data && analyze(data),[data])
  useEffect(()=>{
    if (!data || !session || demo || !online || !cloud) return
    let live=true
    const run=async()=>{
      if (busy.current) return
      busy.current=true;setSync('同步中…')
      try {await sync(db);setSync('云端已同步')}
      catch(error) {setSync('同步失败：'+cloudMessage(error))}
      finally {busy.current=false}
    }
    const pending=window.setTimeout(()=>{if(live) void run()},500)
    const poll=window.setInterval(run,20000)
    return ()=>{live=false;window.clearTimeout(pending);window.clearInterval(poll)}
  },[data,db,session,online,request])
  const settings=data?.settings.find(row=>row.id===settingsId && !row.deleted_at) ?? defaultSettings
  useEffect(()=>{
    const color=settings.theme==='light' ? '#f4f2ee' : '#141515'
    if (!inline) {
      document.documentElement.dataset.theme=settings.theme
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content',color)
    }
  },[settings.theme])
  const notify=(message:string)=>{setToast(message);bumpNotice(v=>v+1);window.dispatchEvent(new CustomEvent('iron-log-notice',{detail:message}))}
  const guard=async(job:()=>Promise<unknown>,message?:string)=>{
    try {await job();if(message)notify(message);return true}
    catch(error){notify(cloudMessage(error));return false}
  }
  function navigate(next: Page) {
    setPage(next);setMenu(false)
    window.scrollTo(0,0)
  }
  function showPage(next: Page) {
    if(next==='today'){setSelected(null);setDate(dayKey())}
    if(next==='exercises')setExercise(null)
    navigate(next)
  }
  function edit(workout: Workout) {setSelected(workout.id);setDate(workout.date);navigate('today')}
  if(dbState==='failed') return <main className="loading"><ErrorBox text="无法打开本地数据库。请检查浏览器存储权限并重新加载。"/></main>
  if(!data || !analysis) return <div className="loading" role="status">正在读取训练记录…</div>
  const status = !online ? '离线 · 本机记录' : session && !demo ? syncStatus : '本地存储'
  const active = entries.find(e=>e.id===page)!
  const content = {today:Today,calendar:Calendar,exercises:Exercises,stats:Stats,settings:Settings,templates:Templates,body:Body}
  const Content=content[page]
  return <Context.Provider value={{db,data,analysis,settings,page,navigate,selected,edit,selectedDate,setDate,goExercise:id=>{setExercise(id);navigate('exercises')},
    exerciseId,notify,guard,online,syncStatus:status,requestSync:()=>bumpSync(v=>v+1),session,demo,standalone,lock,restEnd,setRestEnd}}>
    <div className="iron-app" data-theme={settings.theme}>
      <aside className={'sidebar '+(mobileMenu?'open':'')}>
        <button className="brand" onClick={()=>showPage('today')}><span className="brand-mark"><Dumbbell size={22} strokeWidth={2.5}/></span><span><strong>力记</strong><small>个人训练日志</small></span></button>
        <button className="icon ghost mobile-close" aria-label="关闭菜单" onClick={()=>setMenu(false)}><X size={21}/></button>
        <div className="side-links"><div className="side-label">训练</div>
          {entries.filter(e=>['today','calendar','exercises','stats'].includes(e.id)).map(e=><button key={e.id}
            className={'side-link '+(page===e.id?'current':'')} aria-current={page===e.id?'page':undefined} onClick={()=>showPage(e.id)}><e.icon size={19}/>{e.full}</button>)}
          <div className="side-label second">管理</div>
          {entries.filter(e=>['templates','body','settings'].includes(e.id)).map(e=><button key={e.id}
            className={'side-link '+(page===e.id?'current':'')} aria-current={page===e.id?'page':undefined} onClick={()=>showPage(e.id)}><e.icon size={19}/>{e.full}</button>)}
        </div>
        <div className="side-bottom"><span className="avatar"><Activity size={18}/></span><div><strong>{demo?'示例工作区':'我的工作区'}</strong><small>{session?.user.email ?? '个人账户'}</small></div></div>
      </aside>
      {mobileMenu && <button className="menu-overlay" onClick={()=>setMenu(false)} aria-label="关闭菜单"/>}
      <div className="workspace"><header className="topbar"><div className="topbar-inner">
        <button className="brand mobile-brand" onClick={()=>showPage('today')}><span className="brand-mark"><Dumbbell size={20}/></span><strong>力记</strong></button>
        <div className="breadcrumb"><span>工作区</span><ChevronRight size={14}/><b>{active.full}</b></div>
        <div className="top-actions">
          <span className="connection" role="status" title={status}>{online ? <i/> : <WifiOff size={14}/>}<span>{status}</span></span>
          <button className="icon ghost desktop-help" aria-label="安装与使用说明" title="安装与使用说明" onClick={()=>{navigate('settings');window.requestAnimationFrame(()=>document.getElementById('install')?.scrollIntoView())}}><CircleHelp size={19}/></button>
          {restEnd && page!=='today' && <button className="icon ghost" aria-label="返回休息计时" onClick={()=>navigate('today')}><Timer size={19}/></button>}
          {storedPin() && !inline && <button className="icon ghost" aria-label="立即锁定" onClick={lock}><LockKeyhole size={18}/></button>}
          <button className="icon ghost mobile-trigger" aria-label="更多菜单" onClick={()=>setMenu(v=>!v)}><Menu size={22}/></button>
        </div>
      </div></header><main className="content">{authError && <ErrorBox text={authError}/>}<Content/></main></div>
      <nav className="bottom-nav" aria-label="主导航">{entries.slice(0,5).map(e=><button key={e.id} className={page===e.id?'current':''}
        aria-current={page===e.id?'page':undefined} onClick={()=>showPage(e.id)}><e.icon size={21}/>{e.label}</button>)}</nav>
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  </Context.Provider>
}
