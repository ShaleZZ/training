import { useRef, useState, type FormEvent } from 'react'
import { Activity, Cloud, Download, LayoutTemplate, LockKeyhole, Smartphone, Upload } from 'lucide-react'
import { useLog } from '../ctx'
import { backupCsv, backupJson, download, restore, validateBackup } from '../lib/backup'
import { guest, LogDB, patch, seed, settingsId } from '../lib/db'
import { checkPin, clearPin, savePin, storedPin } from '../lib/pin'
import { cloud } from '../lib/supabase'
import type { Dataset, Settings as Options } from '../types'
import { Confirm, Modal, Numeric, PageTitle, Panel } from '../components/ui'

export function Settings() {
  const log=useLog()
  const {db,data,session,settings,guard,notify,demo,navigate}=log
  const [backup,setBackup]=useState<Dataset|null>(null)
  const [showPin,setShowPin]=useState(false)
  const [pinEnabled,setPinEnabled]=useState(!!storedPin())
  const [adopt,setAdopt]=useState(false)
  const [checking,setChecking]=useState(false)
  const [email,setEmail]=useState('')
  const [password,setPassword]=useState('')
  const [importing,setImporting]=useState(false)
  const file=useRef<HTMLInputElement>(null)
  const inline=import.meta.env.MODE==='codex'
  function save(change:Partial<Options>){void guard(()=>patch(db,'settings',settingsId,change))}
  async function signIn(event:FormEvent) {
    event.preventDefault()
    if(!cloud || checking)return
    setChecking(true)
    const ok=await guard(async()=>{
      const result=await cloud!.auth.signInWithPassword({email:email.trim(),password})
      if(result.error)throw result.error
    },'已登录，正在同步')
    if(ok)setPassword('')
    setChecking(false)
  }
  async function read(input:File|undefined) {
    if(!input)return
    setImporting(true)
    try {
      if(input.size>32*1024*1024)throw new Error('备份文件须小于 32 MB')
      setBackup(validateBackup(JSON.parse(await input.text())))
    } catch (error) {notify(error instanceof Error ? '导入失败：'+error.message : '无法读取文件')}
    finally {setImporting(false);if(file.current)file.current.value=''}
  }
  return <>
    <PageTitle title="设置" description="管理记录偏好、设备隐私与数据备份。"/>
    <div className="responsive-pair settings-grid">
      <Panel title="记录偏好">
        <div className="stack">
          <label>重量单位<select value={settings.unit} onChange={e=>save({unit:e.target.value as Options['unit']})}><option value="kg">kg · 公斤</option><option value="lb">lb · 磅</option></select></label>
          <label>默认休息时间（秒）<Numeric label="默认休息秒数" value={settings.rest_seconds} min={5} max={3600} integer onChange={n=>save({rest_seconds:n ?? 90})}/></label>
          <label>外观<select value={settings.theme} onChange={e=>save({theme:e.target.value as Options['theme']})}><option value="dark">深色</option><option value="light">浅色</option></select></label>
          <label className="check"><input type="checkbox" checked={settings.show_rpe} onChange={e=>save({show_rpe:e.target.checked})}/>记录页显示 RPE / RIR</label>
        </div>
      </Panel>
      <Panel title="设备隐私" right={<LockKeyhole size={18} className="accent"/>}>
        <p className="muted">PIN 会在重新打开时锁定本设备的记录界面。</p>
        <div className="button-row">
          <button className="button" disabled={inline} onClick={()=>setShowPin(true)}>{pinEnabled?'管理 PIN':'设置 PIN'}</button>
          {pinEnabled && <button className="button" onClick={log.lock}>立即锁定</button>}
        </div>
        {inline && <p className="muted">设备 PIN 可在浏览器版试用。</p>}
      </Panel>
      <Panel title="数据备份">
        <p className="muted">JSON 可完整恢复。CSV 包含训练组，可用电子表格打开。</p>
        <div className="button-row"><button className="button" onClick={()=>download(backupJson(data),'json')}><Download size={17}/>导出 JSON</button>
          <button className="button" onClick={()=>download(backupCsv(data),'csv')}><Download size={17}/>导出 CSV</button></div>
        <input ref={file} type="file" accept=".json,application/json" className="sr-only" tabIndex={-1} onChange={e=>void read(e.target.files?.[0])}/>
        <button className="button" disabled={importing} onClick={()=>file.current?.click()}><Upload size={17}/>{importing?'正在验证…':'导入 JSON 恢复'}</button>
      </Panel>
      <Panel title="云同步" right={<Cloud size={19} className="accent"/>}>
        <p className="muted" role="status">{log.syncStatus}</p>
        {demo || !cloud ? <p className="muted">{demo ? '示例工作区独立保存。可在部署后的个人工作区登录。' : '配置 Supabase 环境变量后，可登录并跨设备同步。'}</p> : session ?
          <div className="stack"><p>{session.user.email}</p>
            <div className="button-row"><button className="button" disabled={!log.online} onClick={log.requestSync}>立即同步</button>
              <button className="button" onClick={()=>setAdopt(true)}>合并本机访客记录</button>
              <button className="button" onClick={()=>void guard(async()=>{const {error}=await cloud!.auth.signOut({scope:'local'});if(error)throw error})}>退出登录</button></div></div> :
          <form className="stack" onSubmit={e=>void signIn(e)}>
            <label>邮箱<input type="email" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)} required/></label>
            <label>密码<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} required/></label>
            <button className="button primary" disabled={!log.online || checking}>{checking?'登录中…':'登录同步'}</button>
          </form>}
      </Panel>
      <div id="install"><Panel title="添加到主屏幕" right={<Smartphone size={18} className="accent"/>}>
        {log.standalone ? <p className="muted">已在主屏幕模式运行。</p> :
        <p className="muted">在 iPhone Safari 打开部署地址，点击「分享」→「添加到主屏幕」→「添加」。</p>}
      </Panel></div>
      <Panel title="其他记录">
        <button className="quick-link" onClick={()=>navigate('templates')}><span className="tool-ico"><LayoutTemplate size={18}/></span><b>训练模板</b></button>
        <button className="quick-link" onClick={()=>navigate('body')}><span className="tool-ico"><Activity size={18}/></span><b>身体指标</b></button>
      </Panel>
    </div>
    {backup && <Confirm title="用备份恢复数据？" message={'备份包含 '+backup.workouts.filter(w=>!w.deleted_at).length+' 条训练。恢复会替换当前记录；云同步开启时，替换也会同步到其他设备。'}
      label="确认恢复" onClose={()=>setBackup(null)} onConfirm={async()=>{await restore(db,backup,true);notify('已恢复备份')}}/>}
    {showPin && <PinForm enabled={pinEnabled} onClose={()=>setShowPin(false)} onSaved={value=>{setPinEnabled(value);setShowPin(false)}}/>}
    {adopt && <Confirm title="合并本机访客记录？" message="访客工作区中新增或更新的记录会复制到当前账户，并同步到云端。"
      label="确认合并" onClose={()=>setAdopt(false)} onConfirm={async()=>{
        const local=new LogDB(guest)
        try {await seed(local,false);await restore(db,await local.snapshot());notify('本机记录已合并')}
        finally {local.close()}
      }}/>}
  </>
}
function PinForm({enabled,onClose,onSaved}:{enabled:boolean;onClose:()=>void;onSaved:(value:boolean)=>void}) {
  const {guard}=useLog()
  const [current,setCurrent]=useState('')
  const [next,setNext]=useState('')
  const [again,setAgain]=useState('')
  const [busy,setBusy]=useState(false)
  async function apply(remove:boolean) {
    if(busy)return
    setBusy(true)
    const ok=await guard(async()=>{
      if(enabled && !await checkPin(current))throw new Error('当前 PIN 不正确')
      if(remove)clearPin()
      else {
        if(next!==again)throw new Error('两次输入的 PIN 不一致')
        await savePin(next)
      }
    },remove?'PIN 已关闭':'PIN 已保存')
    setBusy(false)
    if(ok)onSaved(!remove)
  }
  return <Modal title={enabled?'管理 PIN':'设置 PIN'} onClose={onClose}><form className="stack" onSubmit={e=>{e.preventDefault();void apply(false)}}>
    {enabled && <label>当前 PIN<input value={current} type="password" inputMode="numeric" maxLength={8} onChange={e=>setCurrent(e.target.value)} required/></label>}
    <label>新 PIN（4–8 位数字）<input value={next} type="password" inputMode="numeric" pattern="[0-9]{4,8}" maxLength={8} onChange={e=>setNext(e.target.value)} required/></label>
    <label>确认新 PIN<input value={again} type="password" inputMode="numeric" maxLength={8} onChange={e=>setAgain(e.target.value)} required/></label>
    <div className="button-row"><button className="button primary" disabled={busy}>保存 PIN</button>
      {enabled && <button type="button" className="button" disabled={busy} onClick={()=>void apply(true)}>关闭 PIN</button>}</div></form></Modal>
}
