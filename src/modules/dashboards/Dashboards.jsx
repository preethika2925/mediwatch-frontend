import { Link, useNavigate } from 'react-router-dom'
import { current, fmt, useApi, useApp, useLive, useNow, usePatients } from '../../lib'
import { Button, Load, Numbers, Panel, Source, Status, Table, Title } from '../../ui'
import { Station } from '../monitoring/Vitals'
import { DayBars } from '../analytics/LazyCharts'
import { PatientRows } from '../patients/Patients'

const lastDays = rows => Array.from({ length: 7 }, (_, i) => { const d = new Date(Date.now() - (6 - i) * 864e5 - new Date().getTimezoneOffset() * 60e3).toISOString().slice(0, 10); return { day: d, critical: 0, warning: 0, ...rows.find(r => r.day === d) } })
const ORDER = ['critical', 'disconnected', 'warning', 'invalid', 'nodata', 'stale', 'unset', 'normal']
export function StaffDashboard() {
  const { user } = useApp(), q = usePatients(), { alerts } = useLive(), now = useNow(5000), stats = useApi('/alert-stats', ['alerts-changed'])
  return <><Title sub="Live readings for the patients assigned to you.">Dashboard</Title><Load q={q}>{list => {
    const inside = list.filter(p => p.admission_status === 'admitted'), n = (...s) => inside.filter(p => s.includes(current(p, now))).length
    const focus = [...inside].sort((a, b) => ORDER.indexOf(current(a, now)) - ORDER.indexOf(current(b, now)) || a.id - b.id)[0]
    return <div className="space-y-5">
      <Numbers items={[['Admitted patients', inside.length], ['Critical', n('critical'), 'text-crit'], ['Warning', n('warning'), 'text-warnink'], ['Normal', n('normal'), 'text-okink'], ['Data problem', n('disconnected', 'invalid', 'nodata', 'stale')], ['Open events', alerts.length]]} />
      {focus && <section><div className="mb-3 flex flex-wrap items-center gap-3"><h2 className="text-xl">{focus.name}, room {focus.room || 'not set'}</h2><Status s={current(focus, now)} /><Source p={focus} /><Link to={`/patients/${focus.id}`} className="tap font-semibold text-medical hover:underline">Open patient</Link></div><Station p={focus} /></section>}
      <Panel title={user.role === 'nurse' ? 'Assigned patients' : 'My patients'}><PatientRows list={inside} /></Panel>
      <Panel title="Emergency events, last 7 days"><Load q={stats}>{s => <DayBars data={lastDays(s)} series={[['critical', 'Critical', '#E53935'], ['warning', 'Warning', '#F4B400']]} />}</Load></Panel></div>
  }}</Load></>
}
export function DeskDashboard() {
  const p = useApi('/patients', ['notification']), a = useApi('/appointments', ['notification']), rooms = useApi('/rooms', ['notification']), stats = useApi('/desk-stats', ['notification']), nav = useNavigate(), day = new Date().toDateString()
  const beds = (rooms.data || []).reduce((s, r) => s + r.capacity, 0), used = (rooms.data || []).reduce((s, r) => s + r.patients.length, 0)
  return <><Title action={<Button onClick={() => nav('/register')}>Register patient</Button>}>Dashboard</Title><Load q={p}>{l => { const n = s => l.filter(x => x.admission_status === s); return <div className="space-y-5">
    <Numbers items={[['Admitted', n('admitted').length], ['Awaiting admission', n('pending').length], ['Discharged', n('discharged').length], ['Without a room', n('admitted').filter(x => !x.room).length], ['Free beds', beds - used], ['Appointments today', (a.data || []).filter(x => new Date(x.at).toDateString() === day && x.status === 'booked').length]]} />
    <div className="grid items-start gap-5 xl:grid-cols-2"><Panel title="Awaiting admission"><Table empty="Nobody is waiting." head={['Patient', 'Phone', '']} rows={n('pending').map(x => ({ key: x.id, cells: [<><b>{x.name}</b><span className="block text-sm text-soft">{x.code}</span></>, x.phone, <Button small look="quiet" onClick={() => nav('/admissions')}>Admit</Button>] }))} /></Panel>
      <Panel title="Appointments today"><Table empty="No appointments today." head={['Time', 'Patient', 'Doctor']} rows={(a.data || []).filter(x => new Date(x.at).toDateString() === day && x.status === 'booked').map(x => ({ key: x.id, cells: [fmt(x.at), x.patient_name, x.doctor_name] }))} /></Panel>
      <Panel title="Admissions and discharges, last 7 days" className="xl:col-span-2"><Load q={stats}>{s => <DayBars data={s} series={[['admitted', 'Admitted', '#1565C0'], ['discharged', 'Discharged', '#0E9384']]} />}</Load></Panel></div></div> }}</Load></>
}
