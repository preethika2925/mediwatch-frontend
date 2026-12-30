import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate, Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Bell, BedDouble, CalendarDays, ClipboardList, Cpu, DoorOpen, FileText, HeartPulse, History, LayoutDashboard, LineChart, LogIn, LogOut, Menu, NotebookPen, PanelLeftClose, PanelLeftOpen, Pill, Salad, Search, ServerCog, Siren, Unplug, UserPlus, UserRound, UserRoundCheck, Users, WifiOff, X } from 'lucide-react'
import { ago, api, useApp, useLive, useNow } from '../../lib'
import { cx } from '../../ui'

// null starts a new group
const NAV = {
  doctor: [['/', 'Dashboard', LayoutDashboard], ['/patients', 'Patient management', Users], ['/assigned', 'Assigned patients', UserRoundCheck], ['/live', 'Live monitoring', HeartPulse], ['/analytics', 'Health analytics', LineChart], null, ['/alerts', 'Emergency alerts', Siren], ['/history', 'Emergency history', History], null,
    ['/reports', 'Medical reports', FileText], ['/medical-history', 'Medical history', ClipboardList], ['/notes', 'Clinical notes', NotebookPen], ['/medications', 'Medication records', Pill], ['/lifestyle', 'Patient lifestyle', Salad], null, ['/appointments', 'Appointments', CalendarDays], ['/devices', 'Device management', Cpu], ['/notifications', 'Notifications', Bell], ['/profile', 'Profile settings', UserRound]],
  nurse: [['/', 'Dashboard', LayoutDashboard], ['/assigned', 'Assigned patients', UserRoundCheck], ['/live', 'Live monitoring', HeartPulse], ['/vital-history', 'Vital history', LineChart], null, ['/alerts', 'Emergency alerts', Siren], ['/history', 'Emergency history', History], null, ['/observations', 'Nursing observations', NotebookPen], ['/care', 'Patient care records', ClipboardList], null, ['/devices', 'Device status', Cpu], ['/notifications', 'Notifications', Bell], ['/profile', 'Profile settings', UserRound]],
  receptionist: [['/', 'Dashboard', LayoutDashboard], ['/register', 'Register patient', UserPlus], ['/patients', 'Patient basic details', Users], ['/search', 'Patient search', Search], null, ['/appointments', 'Appointment management', CalendarDays], ['/rooms', 'Room allocation', BedDouble], ['/admissions', 'Admission management', LogIn], ['/discharge', 'Discharge management', DoorOpen], null, ['/notifications', 'Notifications', Bell], ['/profile', 'Profile settings', UserRound]],
  patient: [['/', 'My dashboard', LayoutDashboard], ['/my/live', 'My live monitoring', HeartPulse], ['/my/graphs', 'My health graphs', LineChart], null, ['/my/reports', 'My medical reports', FileText], ['/my/history', 'My medical history', ClipboardList], ['/history', 'My emergency history', History], null, ['/my/admission', 'My admission details', BedDouble], ['/my/team', 'My doctor and nurse', Users], ['/appointments', 'My appointments', CalendarDays], ['/notifications', 'My notifications', Bell], ['/profile', 'My profile', UserRound]],
  admin: [['/', 'Staff accounts', Users], ['/devices', 'Device management', Cpu], ['/audit', 'Audit log', History], ['/system', 'System status', ServerCog], ['/notifications', 'Notifications', Bell], ['/profile', 'Profile settings', UserRound]]
}
export const ROLE = { doctor: 'Doctor', nurse: 'Nurse', receptionist: 'Receptionist', patient: 'Patient', admin: 'Administrator' }

function AlertBar() {
  const { user, toast } = useApp(), { alerts, refresh } = useLive(), now = useNow(), [folded, fold] = useState(null)
  const open = alerts.filter(a => !a.ack_at && !a.resolved_at).sort((a, b) => (b.severity === 'critical') - (a.severity === 'critical') || new Date(b.detected_at) - new Date(a.detected_at))
  const a = open[0]
  if (!a) return null
  if (user.role === 'patient') return <div role="status" className="border-b border-crit/30 bg-[#fdeaea] px-5 py-3 font-medium text-critink">A {a.label.toLowerCase()} reading is outside your set range. {['delivered', 'acknowledged'].includes(a.status) ? 'Your care team has been alerted.' : 'Tell a nurse if you feel unwell.'}</div>
  const critical = open.some(x => x.severity === 'critical')
  if (folded === a.id) return <button onClick={() => fold(null)} className={cx('flex w-full items-center gap-2 px-5 py-2 font-bold', critical ? 'bg-crit text-white' : 'bg-warn text-navy')}><Siren size={18} />{open.length} alert{open.length > 1 && 's'} waiting. Show</button>
  const ack = async () => { try { await api(`/alerts/${a.id}/ack`, 'POST'); toast('Alert acknowledged') } catch (e) { toast(e.message, true) } refresh() }
  return (
    <motion.div role="alert" key={a.id} initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className={cx('px-4 py-3 sm:px-5 sm:py-4 short:py-2', a.severity === 'critical' ? 'bg-crit text-white' : 'bg-warn text-navy')}>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 short:gap-y-1"><Siren size={38} aria-hidden className="hidden shrink-0 sm:block" />
        <div className="min-w-0 basis-full sm:flex-1 sm:basis-80"><p className="font-display text-lg leading-snug font-extrabold sm:text-xl">{a.severity === 'critical' ? 'Critical alert' : 'Warning'}: {a.label} <span className="num text-2xl">{a.reading} {a.unit}</span></p>
          <p className="text-sm font-semibold sm:text-[1.05rem]">{a.patient_name}, {a.patient_code}, room {a.room || 'not set'}. Configured range {a.ref_low}–{a.ref_high}. {a.severity === 'critical' ? 'Immediate clinical review required.' : 'Review needed.'}</p>
          <p className="text-sm font-medium sm:text-base">Detected {ago(a.detected_at, now)}, not acknowledged{a.source === 'simulated' && '. Simulated reading'}{open.length > 1 && `. ${open.length - 1} more waiting`}</p></div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto sm:flex-nowrap"><button onClick={ack} className="grow rounded-lg bg-white px-3 py-2.5 font-bold max-[350px]:text-sm whitespace-nowrap text-critink sm:px-4">Acknowledge</button><Link to={`/alerts/${a.id}`} className="grow rounded-lg border-2 border-current px-3 py-2 text-center sm:px-4 font-bold whitespace-nowrap">Open event</Link><button onClick={() => fold(a.id)} aria-label="Fold alert" className="grid place-items-center px-1"><X /></button></div></div>
    </motion.div>
  )
}

export default function Shell() {
  const { user, setUser } = useApp(), { alerts, online, unread, lost = [], dismissLost } = useLive(), now = useNow(), nav = useNavigate(), loc = useLocation(), [menu, setMenu] = useState(false), [s, setS] = useState(''), [slim, setSlim] = useState(() => localStorage.getItem('mw-slim') === '1')
  const waiting = alerts.filter(a => !a.ack_at && !a.resolved_at).length
  const out = async () => { await api('/auth/logout', 'POST').catch(() => {}); setUser(null) }
  const fold = () => { localStorage.setItem('mw-slim', slim ? '0' : '1'); setSlim(!slim) }
  useEffect(() => { // an open phone menu closes with Escape and holds the page still behind it
    if (!menu) return
    const key = e => e.key === 'Escape' && setMenu(false), wide = matchMedia('(min-width: 64rem)'), shut = () => wide.matches && setMenu(false)
    document.body.style.overflow = 'hidden'; addEventListener('keydown', key); wide.addEventListener('change', shut)
    return () => { document.body.style.overflow = ''; removeEventListener('keydown', key); wide.removeEventListener('change', shut) }
  }, [menu])
  const search = ['doctor', 'nurse', 'receptionist'].includes(user.role)
  return (
    <div className={cx('transition-[padding] duration-200', slim ? 'lg:pl-[4.5rem]' : 'lg:pl-68')}>
      <aside className={cx('fixed inset-y-0 left-0 z-40 flex w-68 max-w-[85vw] flex-col bg-navy pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-white transition-[transform,width] duration-200 lg:visible lg:translate-x-0', slim && 'lg:w-[4.5rem]', !menu && 'invisible', !menu && '-translate-x-full')}>
        <div className="flex items-center"><Link to="/" onClick={() => setMenu(false)} className="flex flex-1 items-center gap-3 px-4.5 py-4" aria-label="MediWatch AI"><img src="/logo.svg" alt="" className="size-9" /><span className={cx('font-display text-xl font-extrabold whitespace-nowrap', slim && 'lg:hidden')}>MediWatch AI</span></Link><button onClick={() => setMenu(false)} aria-label="Close menu" className="mr-2 grid size-11 place-items-center rounded-lg text-[#c4d4e8] hover:bg-white/10 lg:hidden"><X size={22} /></button></div>
        <nav className="flex-1 space-y-0.5 overflow-x-hidden overflow-y-auto overscroll-contain px-3" aria-label="Main">{NAV[user.role].map((item, i) => { if (!item) return <hr key={i} className="my-2 border-white/15" />; const [to, label, Icon] = item, n = to === '/alerts' ? waiting : to === '/notifications' ? unread : 0; return <NavLink key={to} title={slim ? label : undefined} aria-label={label} to={to} end={to === '/'} onClick={() => setMenu(false)} className={({ isActive }) => cx('relative flex items-center gap-3 rounded-lg px-3 py-2 font-medium pointer-coarse:min-h-11 whitespace-nowrap transition-colors', isActive ? 'bg-medical text-white' : 'text-[#c4d4e8] hover:bg-white/10')}><Icon size={20} aria-hidden className="shrink-0" /><span className={cx(slim && 'lg:hidden')}>{label}</span>{n > 0 && <b className={cx('ml-auto rounded-full px-2 text-sm', to === '/alerts' ? 'bg-crit' : 'bg-medical ring-1 ring-white/40', slim && 'lg:absolute lg:top-0 lg:right-0 lg:px-1.5 lg:text-xs')}>{n > 99 ? '99+' : n}</b>}</NavLink> })}</nav>
        <button onClick={fold} aria-label={slim ? 'Widen menu' : 'Narrow menu'} className="mx-3 hidden items-center gap-3 rounded-lg px-3 py-2 font-medium text-[#c4d4e8] hover:bg-white/10 lg:flex">{slim ? <PanelLeftOpen size={20} /> : <><PanelLeftClose size={20} />Narrow menu</>}</button>
        <button onClick={out} aria-label="Sign out" className="m-3 mt-0 flex items-center gap-3 rounded-lg px-3 py-2.5 font-medium text-[#c4d4e8] hover:bg-white/10"><LogOut size={20} className="shrink-0" /><span className={cx(slim && 'lg:hidden')}>Sign out</span></button>
      </aside>
      {menu && <div className="fixed inset-0 z-30 bg-navy/50 lg:hidden" onClick={() => setMenu(false)} />}
      <header className="sticky top-0 z-20 short:-top-[4.2rem]"><div className="gutter flex items-center gap-3 border-b border-line bg-white pt-[calc(0.75rem+env(safe-area-inset-top))] pb-3">
        <button className="-ml-2 grid size-11 shrink-0 place-items-center rounded-lg hover:bg-sky lg:hidden" aria-label="Open menu" aria-expanded={menu} onClick={() => setMenu(true)}><Menu /></button>
        {search && <form onSubmit={e => { e.preventDefault(); nav(`${user.role === 'receptionist' ? '/search' : '/patients'}?search=${encodeURIComponent(s)}`) }} className="relative min-w-0 max-w-sm flex-1"><Search size={18} className="absolute top-1/2 left-3 -translate-y-1/2 text-soft" /><input value={s} onChange={e => setS(e.target.value)} aria-label="Search patients" placeholder="Search name, ID or room" className="w-full rounded-lg border border-line bg-page py-2 pr-3 pl-10 text-ellipsis placeholder:text-ellipsis" type="search" enterKeyHint="search" /></form>}
        <time className="num ml-auto hidden text-soft md:block">{new Date(now).toLocaleString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</time>
        {<Link to="/notifications" aria-label={`Notifications, ${unread} unread`} className="relative ml-auto grid shrink-0 place-items-center rounded-lg p-2 hover:bg-sky pointer-coarse:size-11 md:ml-0"><Bell size={22} />{unread > 0 && <b className="absolute -top-0.5 -right-0.5 rounded-full bg-crit px-1.5 text-xs text-white">{unread > 99 ? '99+' : unread}</b>}</Link>}
        <Link to="/profile" className="hidden items-center gap-2 rounded-lg px-2 py-1 hover:bg-sky sm:flex"><span className="flex size-9 items-center justify-center rounded-full bg-sky text-medical"><UserRound size={20} /></span><span className="leading-tight"><b className="block">{user.name}</b><span className="text-sm text-soft">{ROLE[user.role]}</span></span></Link>
      </div>
        {!online && <p role="alert" className="flex items-center gap-2 bg-navy px-5 py-2 font-semibold text-white"><WifiOff size={18} />Live connection lost. Readings on screen may be old. Reconnecting…</p>}
        <AlertBar />
        {user.role !== 'patient' && lost.map(d => <p key={d.patientId} role="alert" className="flex items-center gap-2 border-b border-line bg-[#fff4d1] px-5 py-2 font-semibold text-warnink"><Unplug size={18} className="shrink-0" />Monitor {d.code} has stopped sending for {d.patientName}, room {d.room || 'not set'}. Check the patient and the device.<button className="ml-auto grid shrink-0 place-items-center" aria-label="Dismiss" onClick={() => dismissLost(d.patientId)}><X size={18} /></button></p>)}
      </header>
      <AnimatePresence mode="wait"><motion.main key={loc.pathname.split('/').slice(0, 3).join('/')} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} className="gutter mx-auto max-w-[93.75rem] pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] md:pt-6"><Outlet /></motion.main></AnimatePresence>
    </div>
  )
}
