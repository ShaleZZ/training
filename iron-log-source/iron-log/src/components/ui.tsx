import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Activity, ArrowDownRight, CircleAlert, Dumbbell, X } from 'lucide-react'

export function Empty({ title, description, action }: {title:string;description?:string;action?:ReactNode}) {
  return <div className="empty"><Dumbbell size={25} /><strong>{title}</strong>{description && <p>{description}</p>}{action}</div>
}
export function PageTitle({ title, description, action }: { title:string; description?:string; action?:ReactNode }) {
  return <header className="page-title"><div><h1>{title}</h1>{description && <p>{description}</p>}</div>{action}</header>
}
export function Panel({ title, right, children, className = '' }: { title?:string;right?:ReactNode;children:ReactNode;className?:string }) {
  return <section className={'panel '+className}>{title && <div className="panel-head"><h2>{title}</h2>{right}</div>}{children}</section>
}
export function Stat({ icon, title, value, unit, note }: { icon:ReactNode;title:string;value:ReactNode;unit?:string;note?:string }) {
  return <div className="stat panel"><div className="stat-label"><span>{title}</span><span className="stat-icon">{icon}</span></div>
    <div className="stat-value">{value}{unit && <small>{unit}</small>}</div>{note && <small className="stat-note">{note}</small>}</div>
}
export function Modal({ title, onClose, children }: { title:string;onClose:()=>void;children:ReactNode }) {
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const [notice,setNotice] = useState('')
  useEffect(()=>{
    const show = (event: Event)=>setNotice((event as CustomEvent<string>).detail)
    window.addEventListener('iron-log-notice',show)
    return ()=>window.removeEventListener('iron-log-notice',show)
  },[])
  useEffect(() => {
    const el = dialog.current
    if (el && !el.open) el.showModal()
  },[])
  return <dialog ref={dialog} className="modal" aria-labelledby={id}
    onCancel={e=>{e.preventDefault();onClose()}} onClick={e=>{if(e.target===e.currentTarget) onClose()}}>
    <div className="modal-inner"><div className="panel-head"><h2 id={id}>{title}</h2>
      <button className="icon ghost" aria-label="关闭" onClick={onClose}><X size={20}/></button></div>{notice && <p className="error-box" role="status">{notice}</p>}{children}</div>
  </dialog>
}
export function Confirm({ title, message, onClose, onConfirm, label='确认删除' }: {
  title:string;message:string;onClose:()=>void;onConfirm:()=>Promise<void>;label?:string
}) {
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  return <Modal title={title} onClose={()=>{if(!busy) onClose()}}>
    <p className="muted flex items-start gap-2"><CircleAlert className="shrink-0" size={18}/>{message}</p>
    {error && <p className="error">{error}</p>}
    <div className="modal-actions"><button className="button" disabled={busy} onClick={onClose}>取消</button>
      <button className="button danger" disabled={busy} onClick={async()=> {
        setBusy(true)
        try { await onConfirm(); onClose() } catch { setError('操作失败，请重试。');setBusy(false) }
      }}>{busy ? '正在处理…' : label}</button></div>
  </Modal>
}
export function Numeric({ value, onChange, label, min=0, max=10000, integer=false, empty=false, id }: {
  value:number|null;onChange:(value:number|null)=>void;label:string;min?:number;max?:number;integer?:boolean;empty?:boolean;id?:string
}) {
  const [draft,setDraft] = useState<string|null>(null)
  const normalized = (n: number) => Math.max(min, Math.min(max, integer ? Math.round(n) : n))
  const commit = (text:string) => {
    if (!text.trim()) { onChange(empty ? null : min); return }
    if (Number.isFinite(Number(text))) onChange(normalized(Number(text)))
  }
  return <input id={id} className="number" aria-label={label} type="text" inputMode={integer ? 'numeric' : 'decimal'}
    value={draft ?? (value === null ? '' : String(value))} placeholder="—" onFocus={e=>e.target.select()}
    onChange={e=>{
      const next=e.target.value.replace('。','.').replace(',','.')
      if (!/^\d{0,7}(\.\d{0,6})?$/.test(next)) return
      setDraft(next)
      if (/^\d+(\.\d+)?$/.test(next) && Number(next)>=min && Number(next)<=max && (!integer || Number.isInteger(Number(next)))) commit(next)
    }} onBlur={()=>{if(draft !== null) commit(draft);setDraft(null)}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur()}}} />
}
export function ErrorBox({ text }: {text:string}) {
  return <div role="alert" className="error-box"><Activity size={18}/><span>{text}</span><ArrowDownRight size={14}/></div>
}
