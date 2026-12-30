import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, BedDouble, CalendarDays, ClipboardPlus, FileCheck, FileText, Info, LogOut, Siren, Unplug, UserPlus, UserRoundCheck, Activity } from 'lucide-react'
import { ago, api, fmt, useApi, useApp, useLive, useNow } from '../../lib'
import { Button, Empty, Load, Panel, Tag, Title, cx } from '../../ui'

const ICON = { critical: Siren, warning: AlertTriangle, emergency_update: Siren, admission: BedDouble, discharge: LogOut, report_new: FileText, report_verify: FileCheck, doctor_assignment: UserRoundCheck, nurse_assignment: UserRoundCheck, device_offline: Unplug, data_missing: Activity, care_update: ClipboardPlus, registration: UserPlus, appointment: CalendarDays, room: BedDouble }
const SEV = { critical: ['red', 'Critical', 'bg-crit text-white'], warning: ['amber', 'Warning', 'bg-[#fff4d1] text-warnink'], info: ['blue', 'Information', 'bg-sky text-medical'] }
const box = 'max-sm:flex-1 max-sm:basis-36 min-w-0 rounded-lg border border-[#b9c9db] bg-white px-3 py-2'

export default function Notifications() {
  const { user, toast } = useApp(), { count, unread } = useLive(), nav = useNavigate(), now = useNow(10e3), [cat, setCat] = useState(''), [sev, setSev] = useState(''), [only, setOnly] = useState(false), [older, setOlder] = useState([]), [more, setMore] = useState(null)
  const url = `/notifications?category=${cat}&severity=${sev}${only ? '&unread=1' : ''}`, q = useApi(url, ['notification', 'resync'])
  const pick = f => v => { f(v); setOlder([]); setMore(null) }
  const read = async (body, silent) => { try { await api('/notifications/read', 'POST', body); if (!body.id) setOlder(o => o.map(n => ({ ...n, read_at: new Date() }))); else setOlder(o => o.map(n => n.id === body.id ? { ...n, read_at: body.unread ? null : new Date() } : n)); count(); q.reload() } catch (e) { if (!silent) toast(e.message, true) } }
  const open = async n => { if (!n.read_at) await read({ id: n.id }, true); if (n.link) nav(n.link) }
  const load = async last => { try { const r = await api(`${url}&before=${last}`); setOlder(o => [...o, ...r.items]); setMore(r.more) } catch (e) { toast(e.message, true) } }
  return <><Title sub={unread ? `${unread} unread` : 'Everything is read.'} action={unread > 0 && <Button look="quiet" onClick={() => read({})}>Mark all as read</Button>}>{user.role === 'patient' ? 'My notifications' : 'Notifications'}</Title>
    <Load q={q}>{d => { const list = [...d.items, ...older.filter(o => !d.items.some(i => i.id === o.id))]; return <><div className="mb-4 flex flex-wrap items-center gap-3"><select aria-label="Category" value={cat} onChange={e => pick(setCat)(e.target.value)} className={box}><option value="">All categories</option>{d.categories.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select><select aria-label="Severity" value={sev} onChange={e => pick(setSev)(e.target.value)} className={box}><option value="">All severities</option>{Object.entries(SEV).map(([k, v]) => <option key={k} value={k}>{v[1]}</option>)}</select><label className="flex items-center gap-2 font-semibold pointer-coarse:min-h-11"><input type="checkbox" checked={only} onChange={e => pick(setOnly)(e.target.checked)} className="size-5 accent-medical" />Unread only</label></div>
      <Panel>{!list.length ? <Empty>{cat || sev || only ? 'Nothing matches these filters.' : 'No notifications yet.'}</Empty> : <ul className="divide-y divide-line"><AnimatePresence initial={false}>{list.map(n => { const Icon = ICON[n.category] || Info, s = SEV[n.severity]; return <motion.li key={n.id} initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className={cx('flex flex-wrap gap-x-3 gap-y-1 py-4 sm:flex-nowrap sm:gap-x-4', !n.read_at && '-mx-5 bg-sky/60 px-5')}>
        <span className={cx('flex size-10 shrink-0 items-center justify-center rounded-full', s[2])}><Icon size={20} aria-hidden /></span><div className="min-w-0 flex-1 max-sm:basis-[calc(100%-3.25rem)]"><div className="flex flex-wrap items-center gap-2">{n.link ? <button onClick={() => open(n)} className={cx('text-left text-medical hover:underline', n.read_at ? 'font-medium' : 'font-bold')}>{n.title}</button> : <span className={n.read_at ? 'font-medium' : 'font-bold'}>{n.title}</span>}{n.severity !== 'info' && <Tag tone={s[0]}>{s[1]}</Tag>}{!n.read_at && <Tag>Unread</Tag>}</div><p className="break-words">{n.body}</p><p className="text-sm text-soft" title={fmt(n.created_at)}>{ago(n.created_at, now)}, {fmt(n.created_at)}</p></div>
        <Button look="text" small className="shrink-0 self-start max-sm:ml-12" onClick={() => read({ id: n.id, unread: !!n.read_at })}>{n.read_at ? 'Mark unread' : 'Mark read'}</Button></motion.li> })}</AnimatePresence></ul>}
        {(more ?? d.more) && <Button look="quiet" className="mt-4" onClick={() => load(list.at(-1).id)}>Show older</Button>}</Panel></> }}</Load></>
}
