import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, ChevronRight, CircleAlert, CircleHelp, Clock, Eye, EyeOff, Siren, Unplug, X } from 'lucide-react'
import { useApp } from './lib'

export const cx = (...a) => a.filter(Boolean).join(' ')
export const Panel = ({ title, action, children, className, plain }) => (
  <section className={cx('bg-white border border-line', plain ? 'rounded-xl' : 'rounded-2xl shadow-[0_2px_10px_#0d23400d]', className)}>
    {title && <header className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4"><h2 className="text-lg">{title}</h2>{action}</header>}
    <div className="p-5">{children}</div>
  </section>
)
const LOOK = { primary: 'bg-medical text-white hover:bg-[#0f4f9a]', quiet: 'bg-white text-medical border border-line hover:bg-sky', danger: 'bg-crit text-white hover:bg-critink', text: 'text-medical hover:underline px-1!' }
export const Button = ({ look = 'primary', small, className, ...p }) => <button type="button" {...p} className={cx('inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors', small ? 'px-3 py-1.5 text-sm' : 'px-4 py-2.5', LOOK[look], className)} />

export const STATUS = {
  normal: { label: 'Normal', cls: 'bg-[#e5f6ee] text-okink', Icon: CheckCircle2, line: '#16A36A' },
  warning: { label: 'Warning', cls: 'bg-[#fff4d1] text-warnink', Icon: AlertTriangle, line: '#F4B400' },
  critical: { label: 'Critical', cls: 'bg-crit text-white', Icon: Siren, line: '#E53935' },
  unset: { label: 'Limits not set', cls: 'bg-sky text-medical', Icon: CircleHelp, line: '#64748B' },
  disconnected: { label: 'Disconnected', cls: 'bg-navy text-white', Icon: Unplug, line: '#0D2340' },
  stale: { label: 'Stale data', cls: 'bg-[#e3e9f0] text-navy', Icon: Clock, line: '#64748B' },
  invalid: { label: 'Invalid reading', cls: 'bg-[#fff4d1] text-warnink', Icon: CircleAlert, line: '#64748B' },
  nodata: { label: 'No data', cls: 'bg-[#e3e9f0] text-navy', Icon: CircleHelp, line: '#B6C3D3' },
  none: { label: 'No reading', cls: 'bg-page text-soft', Icon: CircleHelp, line: '#B6C3D3' }
}
export const Status = ({ s }) => { const { label, cls, Icon } = STATUS[s] || STATUS.none; return <span className={cx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-sm font-semibold whitespace-nowrap', cls)}><Icon size={14} aria-hidden />{label}</span> }
const TONE = { blue: 'bg-sky text-medical', green: 'bg-[#e5f6ee] text-okink', amber: 'bg-[#fff4d1] text-warnink', red: 'bg-[#fdeaea] text-critink', grey: 'bg-page text-soft border border-line' }
export const Tag = ({ tone = 'blue', children }) => <span className={cx('inline-block rounded-full px-2.5 py-0.5 text-sm font-semibold whitespace-nowrap', TONE[tone])}>{children}</span>
export const Simulated = () => <Tag tone="amber"><span className="max-[380px]:text-xs">SIMULATED DATA – Development Testing</span></Tag>
// Real data is only claimed while a real monitor is connected.
export const Source = ({ p }) => p?.latest?.source === 'simulated' ? <Simulated /> : p?.latest && p.device?.online && !p.device.simulated ? <Tag tone="green">REAL SENSOR DATA – Hardware Connected</Tag> : null
export const useTitle = t => useEffect(() => { document.title = t ? `${t} | MediWatch AI` : 'MediWatch AI' }, [t])
export const Crumbs = ({ items }) => <nav aria-label="Breadcrumb" className="mb-3 flex flex-wrap items-center gap-1 text-sm text-soft">{items.map(([to, label], i) => <span key={i} className="flex items-center gap-1">{i > 0 && <ChevronRight size={14} aria-hidden />}{to ? <Link to={to} className="tap font-semibold text-medical hover:underline">{label}</Link> : <span aria-current="page">{label}</span>}</span>)}</nav>
export const Numbers = ({ items }) => <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-3 xl:grid-cols-[repeat(auto-fit,minmax(9rem,1fr))]">{items.map(([l, v, c]) => <div key={l} className="flex flex-col-reverse justify-end bg-white px-5 py-3"><dt className="text-soft">{l}</dt><dd className={cx('num text-3xl font-extrabold', c)}>{v}</dd></div>)}</dl>

export const Title = ({ children, sub, action }) => { useTitle(typeof children === 'string' ? children : ''); return <div className="mb-5 flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-2xl md:text-3xl">{children}</h1>{sub && <p className="mt-1 max-w-[70ch] text-soft">{sub}</p>}</div>{action}</div> }
export const Empty = ({ children }) => <p className="rounded-xl bg-page px-4 py-6 text-center text-soft">{children}</p>
export const Problem = ({ children }) => children ? <p role="alert" className="rounded-lg bg-[#fdeaea] px-3 py-2 font-medium text-critink">{children}</p> : null
export const Load = ({ q, children }) => q.data ? children(q.data) : q.error ? <Problem>{q.error}</Problem> : <div role="status" className="space-y-3 py-4"><span className="sr-only">Loading</span>{[60, 100, 80].map(w => <div key={w} className="h-5 animate-pulse rounded bg-line" style={{ width: `${w}%` }} />)}</div>
export const Facts = ({ items }) => <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">{items.map(([k, v]) => <div key={k}><dt className="text-sm text-soft">{k}</dt><dd className="font-semibold break-words">{v || 'Not recorded'}</dd></div>)}</dl>

// Where a table has no room for its columns, index.css turns each row into a labelled block. The roles keep it a table for screen readers.
export const Table = ({ head, rows, empty = 'Nothing here yet.' }) => !rows.length ? <Empty>{empty}</Empty> : (
  <div className="fold -mx-5 overflow-x-auto px-5" data-cols={head.length > 6 ? 'many' : head.length > 5 ? 'six' : head.length > 3 ? 'some' : 'few'}><table role="table" className="w-full text-left"><thead role="rowgroup"><tr role="row" className="border-b border-line text-sm text-soft">{head.map((h, i) => <th key={i} role="columnheader" className="py-2 pr-4 font-semibold whitespace-nowrap">{h}</th>)}</tr></thead>
    <tbody role="rowgroup">{rows.map((r, i) => <tr key={r.key ?? i} role="row" className="border-b border-line/70 last:border-0 align-top">{(r.cells || r).map((c, j) => <td key={j} role="cell" data-label={head[j]} className="py-3 pr-4">{c}</td>)}</tr>)}</tbody></table></div>
)

const box = 'w-full rounded-lg border border-[#b9c9db] bg-white px-3 py-2.5 focus:border-medical'
export function Input({ f, value, onChange }) {
  const [show, setShow] = useState(false), id = `f-${f.name}`, keys = f.type === 'number' ? 'decimal' : undefined, set = e => onChange(f.name, e.target.value)
  const common = { id, name: f.name, value: value ?? '', onChange: set, required: f.required, className: box }
  return (
    <div className={cx(f.wide && 'sm:col-span-2')}>
      <label htmlFor={id} className="mb-1 block text-sm font-semibold">{f.label}{!f.required && !f.noopt && <span className="font-normal text-soft"> (optional)</span>}</label>
      {f.options ? <select {...common}><option value="">{f.placeholder || 'Choose'}</option>{f.options.map(o => Array.isArray(o) ? <option key={o[0]} value={o[0]}>{o[1]}</option> : <option key={o}>{o}</option>)}</select>
        : f.type === 'area' ? <textarea {...common} rows={3} />
        : <div className="relative"><input {...common} type={f.type === 'password' && show ? 'text' : f.type || 'text'} step={f.step} max={f.max} min={f.min} inputMode={keys} autoCapitalize={f.type === 'password' || f.auto === 'username' ? 'none' : undefined} autoComplete={f.auto || 'off'} placeholder={f.placeholder} />
          {f.type === 'password' && <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'} className="absolute inset-y-0 right-0 grid place-items-center px-3 text-soft">{show ? <EyeOff size={18} /> : <Eye size={18} />}</button>}</div>}
      {f.hint && <p className="mt-1 text-sm text-soft">{f.hint}</p>}
    </div>
  )
}
export function Form({ fields, initial = {}, submit, onSubmit, one, onCancel }) {
  const [v, set] = useState(initial), [error, setError] = useState(null), [busy, setBusy] = useState(false)
  const send = async e => {
    e.preventDefault(); setBusy(true); setError(null)
    try { await onSubmit(v); } catch (x) { setError(x.message) }
    setBusy(false)
  }
  return <form onSubmit={send} className="space-y-4"><div className={cx('grid gap-4', !one && 'sm:grid-cols-2')}>{fields.filter(f => !f.when || f.when(v)).map(f => <Input key={f.name} f={f} value={v[f.name]} onChange={(k, x) => set(o => ({ ...o, [k]: x }))} />)}</div>
    <Problem>{error}</Problem><div className="flex gap-3"><Button type="submit" disabled={busy} className={one && !onCancel ? 'w-full' : ''}>{busy ? 'Please wait…' : submit}</Button>{onCancel && <Button look="quiet" onClick={onCancel}>Cancel</Button>}</div></form>
}
export function Modal({ title, onClose, children, wide }) {
  const ref = useRef()
  useEffect(() => { const d = ref.current; d.showModal(); return () => d.close() }, [])
  return <dialog ref={ref} data-modal onCancel={e => { e.preventDefault(); onClose() }} className={cx('m-auto w-[calc(100%-2rem)] rounded-2xl p-0 text-navy backdrop:bg-navy/50', wide ? 'max-w-4xl' : 'max-w-xl')}>
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}><header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-white px-5 py-3"><h2 className="min-w-0 text-lg break-words">{title}</h2><button onClick={onClose} aria-label="Close" className="-mr-2 grid shrink-0 place-items-center p-1"><X size={20} /></button></header><div className="p-5">{children}</div></motion.div></dialog>
}
export function Toasts() {
  const { toasts } = useApp()
  return <div aria-live="polite" className="fixed right-[max(1rem,env(safe-area-inset-right))] bottom-[max(1rem,env(safe-area-inset-bottom))] z-50 max-w-[calc(100vw-2rem)] space-y-2"><AnimatePresence>{toasts.map(t => <motion.div key={t.id} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className={cx('rounded-lg px-4 py-3 font-medium text-white shadow-lg', t.bad ? 'bg-critink' : 'bg-navy')}>{t.text}</motion.div>)}</AnimatePresence></div>
}
export function Tabs({ items, value, onChange }) {
  const ref = useRef()
  useEffect(() => { // phones show one row that slides: keep the chosen tab in view
    const l = ref.current, t = l.querySelector('[aria-selected=true]'), mark = () => { l.dataset.more = l.scrollWidth - l.clientWidth - l.scrollLeft > 8 ? 'yes' : 'no' }
    if (t) l.scrollLeft = t.offsetLeft - (l.clientWidth - t.clientWidth) / 2
    mark(); l.addEventListener('scroll', mark, { passive: true }); window.addEventListener('resize', mark)
    return () => { l.removeEventListener('scroll', mark); window.removeEventListener('resize', mark) }
  }, [value, items.length])
  return <div ref={ref} role="tablist" className="tabs relative flex max-w-full gap-1 overflow-x-auto rounded-xl bg-sky p-1 sm:flex-wrap">{items.map(([k, l]) => <button key={k} role="tab" aria-selected={k === value} onClick={() => onChange(k)} className={cx('shrink-0 rounded-lg px-3 py-1.5 font-semibold whitespace-nowrap transition-colors', k === value ? 'bg-white text-medical shadow-sm' : 'text-soft hover:text-navy')}>{l}</button>)}</div>
}
export function Confirm({ ask, done }) {
  return <Modal title={ask.title} onClose={() => done(false)}><p className="mb-5">{ask.body}</p><div className="flex gap-3"><Button look={ask.danger ? 'danger' : 'primary'} onClick={() => done(true)}>{ask.action}</Button><Button look="quiet" onClick={() => done(false)}>Go back</Button></div></Modal>
}
export const Secret = ({ title, rows, note, onClose }) => <Modal title={title} onClose={onClose}><dl className="space-y-3">{rows.map(([k, v]) => <div key={k}><dt className="text-soft">{k}</dt><dd className="num text-xl font-bold break-all text-medical select-all">{v}</dd></div>)}</dl><p className="my-4 rounded-lg bg-[#fff4d1] px-3 py-2 font-medium text-warnink">{note}</p><Button onClick={onClose}>Done</Button></Modal>

