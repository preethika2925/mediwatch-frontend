import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { UserRound } from 'lucide-react'
import { ago, cap, current, fmt, fmtDay, merge, useApi, useApp, useLive, useNow, usePatient, usePatients } from '../../lib'
import { Crumbs, Empty, Facts, Load, Panel, Source, Status, Table, Tabs, Tag, Title, cx, useTitle } from '../../ui'
import { Station, VITALS, Wall, shown, vitalState, vitalValue } from '../monitoring/Vitals'
import Limits from '../monitoring/Limits'
import { Graphs, MiniLine } from '../analytics/LazyCharts'
import Trends from '../analytics/Trends'
import Reports, { ReportTrends } from '../reports/Reports'
import Records, { KINDS } from '../history/Records'
import { Events } from '../emergency/Emergency'

const PSTATE = { pending: ['amber', 'Awaiting admission'], admitted: ['blue', 'Admitted'], discharged: ['grey', 'Discharged'] }
export const Admission = ({ s }) => <Tag tone={PSTATE[s][0]}>{PSTATE[s][1]}</Tag>

export function PatientRows({ list, empty = 'No patients are assigned to you.' }) {
  const now = useNow(5000)
  return <Table empty={empty} head={['Patient', 'Room', 'Status', ...VITALS.map(v => v.name), 'Last reading']} rows={list.map(p => ({ key: p.id, cells: [
    <Link to={`/patients/${p.id}`} className="font-semibold text-medical hover:underline">{p.name}<span className="block text-sm font-normal text-soft">{p.code}{p.latest?.source === 'simulated' && ', simulated data'}</span></Link>, p.room || 'Not set', p.admission_status === 'admitted' ? <Status s={current(p, now)} /> : <Admission s={p.admission_status} />,
    ...VITALS.map(v => { const s = shown(p, v, now); return <span className={cx('num text-lg font-bold', s === 'critical' && 'rounded bg-crit px-1.5 text-white', s === 'warning' && 'rounded bg-[#fff4d1] px-1.5 text-warnink', vitalState(p, v, now) !== 'live' && s !== 'critical' && 'text-[#6b7a90]')}>{vitalValue(p, v)}</span> }),
    <span className="text-sm whitespace-nowrap text-soft">{p.latest ? ago(p.latest.ts, now) : 'None'}</span>] }))} />
}
export function PatientList() {
  const [sp] = useSearchParams(), s = sp.get('search') || '', q = usePatients(s), [f, setF] = useState('all')
  return <><Title sub={s ? `Results for "${s}"` : 'Everyone assigned to you, including discharged patients.'}>Patient management</Title><div className="mb-4"><Tabs items={[['all', 'All'], ['admitted', 'Admitted'], ['pending', 'Awaiting admission'], ['discharged', 'Discharged']]} value={f} onChange={setF} /></div>
    <Panel><Load q={q}>{l => <PatientRows list={l.filter(p => f === 'all' || p.admission_status === f)} empty={s ? 'No patient matches your search.' : 'No patients here.'} />}</Load></Panel></>
}
export function Assigned() {
  const q = usePatients(), now = useNow(5000)
  return <><Title sub="Patients in the hospital now, under your care.">Assigned patients</Title><Load q={q}>{l => { const a = l.filter(p => p.admission_status === 'admitted'); return !a.length ? <Panel><Empty>No admitted patients are assigned to you.</Empty></Panel> : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{a.map(p => <Link key={p.id} to={`/patients/${p.id}`} className="block rounded-2xl border border-line bg-white p-5 transition-shadow hover:shadow-md">
    <div className="mb-3 flex items-start justify-between gap-2"><span><b className="block text-lg leading-tight">{p.name}</b><span className="text-soft">{p.code}</span></span><Status s={current(p, now)} /></div>
    <dl className="grid grid-cols-2 gap-2">{[['Room', p.room], ['Age and gender', `${p.age}, ${p.gender}`], ['Doctor', p.doctor_name], ['Nurse', p.nurse_name], ['Admitted', fmtDay(p.admission_date)], ['Reason', p.admission_reason]].map(([k, v]) => <div key={k}><dt className="text-sm text-soft">{k}</dt><dd className="font-semibold">{v || 'Not set'}</dd></div>)}</dl></Link>)}</div> }}</Load></>
}

// ---- One patient ----
const TABS = { doctor: [['overview', 'Overview'], ['live', 'Live monitoring'], ['graphs', 'Graphs'], ['trends', 'AI trends'], ['history', 'Medical history'], ['reports', 'Reports'], ['events', 'Emergencies'], ['admissions', 'Admissions and team'], ['limits', 'Monitoring limits'], ['log', 'Change log']],
  nurse: [['overview', 'Overview'], ['live', 'Live monitoring'], ['graphs', 'Vital history'], ['history', 'Nursing care'], ['events', 'Emergencies'], ['admissions', 'Admissions and team']] }
export function PatientPage() {
  const { id, tab = 'overview' } = useParams(), nav = useNavigate(), { user } = useApp(), q = usePatient(id), now = useNow(5000)
  useTitle(q.data?.name)
  return <Load q={q}>{p => <div className="space-y-5"><Crumbs items={[[user.role === 'nurse' ? '/assigned' : '/patients', user.role === 'nurse' ? 'Assigned patients' : 'Patient management'], [tab !== 'overview' && `/patients/${id}`, p.name], ...(tab === 'overview' ? [] : [[null, TABS[user.role].find(t => t[0] === tab)?.[1] || 'Not found']])]} />
    <div className="flex flex-wrap items-center gap-3"><h1 className="text-2xl md:text-3xl">{p.name}</h1>{p.admission_status === 'admitted' && <Status s={current(p, now)} />}<Admission s={p.admission_status} /><Source p={p} /><p className="w-full text-soft">{p.code}, {p.age} years, {p.gender}, room {p.room || 'not set'}</p></div>
    <Tabs items={TABS[user.role]} value={tab} onChange={t => nav(`/patients/${id}/${t}`)} /><Section p={p} tab={tab} reload={q.reload} /></div>}</Load>
}
const MINE = { overview: 'My dashboard', live: 'My live monitoring', graphs: 'My health graphs', history: 'My medical history', reports: 'My medical reports', admission: 'My admission details', team: 'My doctor and nurse' }
export function MyPage({ tab: fixed }) {
  const params = useParams(), tab = fixed || params.tab, list = useApi('/patients', ['resync', 'device', 'alerts-changed']), live = useLive(), p = merge(list.data?.[0], live)
  return <><Title action={<Source p={p} />}>{MINE[tab] || 'Page not found'}</Title><Load q={list}>{() => MINE[tab] ? <Section p={p} tab={tab} reload={list.reload} /> : <Empty>This page does not exist.</Empty>}</Load></>
}
function Section({ p, tab, reload }) {
  const { user } = useApp(), doctor = user.role === 'doctor'
  if (tab === 'overview') return <Overview p={p} />
  if (tab === 'live') return <Station p={p} />
  if (tab === 'graphs') return <Graphs id={p.id} />
  if (tab === 'history') return <Records p={p} />
  if (tab === 'events') return <Events patient={p.id} />
  if (tab === 'admissions') return <div className="space-y-5"><Stays p={p} /><Team p={p} /></div>
  if (tab === 'admission') return <Stays p={p} />
  if (tab === 'team') return <Team p={p} />
  if (tab === 'reports' && user.role !== 'nurse') return <Reports p={p} />
  if (doctor && tab === 'trends') return <Trends id={p.id} />
  if (doctor && tab === 'limits') return <Limits key={p.id} p={p} reload={reload} />
  if (doctor && tab === 'log') return <Log id={p.id} />
  return <Empty>This page does not exist.</Empty>
}
function Stays({ p }) {
  const q = useApi(`/patients/${p.id}/admissions`)
  return <Panel title="Admissions"><Load q={q}>{l => <Table empty="No admission recorded yet." head={['Admitted', 'Discharged', 'Room', 'Reason']} rows={l.map(a => ({ key: a.id, cells: [fmtDay(a.admitted_on), a.discharged_on ? fmtDay(a.discharged_on) : <Tag>In hospital</Tag>, a.room || 'Not set', a.reason || 'Not recorded'] }))} />}</Load></Panel>
}
function Team({ p }) {
  const q = useApi(`/patients/${p.id}/team`)
  return <Load q={q}>{l => { const now = l.filter(x => !x.ended_at), old = l.filter(x => x.ended_at); return <div className="space-y-5"><div className="grid gap-4 md:grid-cols-2">{['doctor', 'nurse'].map(r => { const x = now.find(y => y.role === r); return <Panel key={r}><div className="flex items-center gap-4"><span className="flex size-14 items-center justify-center rounded-full bg-sky text-medical"><UserRound size={28} /></span><div><p className="text-soft">{cap(r)}</p><p className="text-lg font-bold">{x?.name || 'Not assigned yet'}</p>{x && <p>{x.department}</p>}{x && <p className="text-sm text-soft">Since {fmt(x.assigned_at)}</p>}</div></div></Panel> })}</div>
    {old.length > 0 && <Panel title="Earlier care team"><Table head={['Name', 'Role', 'From', 'To']} rows={old.map(x => ({ key: x.id, cells: [x.name, cap(x.role), fmt(x.assigned_at), fmt(x.ended_at)] }))} /></Panel>}</div> }}</Load>
}
const STATE_TEXT = { nodata: 'No data', none: 'No data' }
function Overview({ p }) {
  const { user } = useApp(), now = useNow(5000), events = useApi(`/alerts?patient=${p.id}`, ['alerts-changed']), reports = useApi(user.role !== 'nurse' && `/patients/${p.id}/reports`, ['reports-changed']), records = useApi(user.role === 'doctor' && `/patients/${p.id}/records`), hist = useApi(user.role === 'patient' && `/patients/${p.id}/history?range=day`)
  const open = events.data?.filter(e => !e.resolved_at) || [], exam = records.data?.find(r => ['clinical_note', 'observation'].includes(r.kind)), rep = reports.data?.[0], hr = hist.data?.points.filter(x => x.heart_rate).map(x => ({ t: x.t, v: x.heart_rate.v })) || [], t = p.thresholds.heart_rate
  return <div className="space-y-5"><Station p={p} /><div className="grid items-start gap-5 lg:grid-cols-2">
    <Panel title="Health status"><Facts items={[['Monitoring status', <Status s={current(p, now)} />], ['Monitor', p.device ? `${p.device.code}, ${p.device.online ? 'connected' : 'disconnected'}` : 'No monitor mapped'], ['Last updated', p.latest ? fmt(p.latest.ts) : STATE_TEXT.none], ['Active events', String(open.length)], ['Previous events', String((events.data?.length || 0) - open.length)],
      ...(user.role === 'doctor' ? [['Last clinical note', exam && fmt(exam.created_at)]] : []), ...(user.role !== 'nurse' ? [['Latest report', rep && `${cap(rep.category)}, ${fmtDay(rep.test_date)}`]] : [])]} /></Panel>
    <Panel title="Patient details"><Facts items={[['Patient ID', p.code], ['Age', `${p.age} years`], ['Gender', p.gender], ['Blood group', p.blood_group], ['Phone', p.phone], ['Emergency contact', p.emergency_contact], ['Admission reason', p.admission_reason], ['Room', p.room], ['Doctor', p.doctor_name], ['Nurse', p.nurse_name]]} /></Panel>
    {hr.length > 1 && <Panel title="My heart rate, last 24 hours" className="lg:col-span-2" action={<Link to="/my/graphs" className="tap font-semibold text-medical hover:underline">All graphs</Link>}><MiniLine data={hr} low={t?.low} high={t?.high} unit="BPM" /></Panel>}</div></div>
}
function Log({ id }) {
  const q = useApi(`/patients/${id}/audit`)
  return <Panel title="Change log"><Load q={q}>{l => <Table empty="No changes recorded." head={['When', 'Who', 'What', 'Detail']} rows={l.map(r => ({ key: r.id, cells: [<span className="whitespace-nowrap">{fmt(r.at)}</span>, r.name, r.action, Object.keys(r.detail).length ? <details><summary className="cursor-pointer text-medical pointer-coarse:py-2.5">Show</summary><pre className="max-w-md overflow-x-auto max-sm:whitespace-pre-wrap max-sm:break-words text-xs">{JSON.stringify(r.detail, null, 1)}</pre></details> : ''] }))} />}</Load></Panel>
}

// ---- Menu pages that work across all patients of a doctor or nurse ----
function Hub({ title, sub, all, children, admitted }) {
  const [sp, set] = useSearchParams(), q = usePatients(), list = q.data?.filter(p => !admitted || p.admission_status === 'admitted'), want = Number(sp.get('patient')), p = list?.find(x => x.id === want) || (!all && list?.[0])
  return <><Title sub={sub} action={<label className="flex max-w-full items-center gap-2 font-semibold max-sm:w-full">Patient<select value={p ? p.id : ''} onChange={e => set(e.target.value ? { patient: e.target.value } : {})} className="min-w-0 rounded-lg border max-sm:flex-1 sm:max-w-[60vw] border-[#b9c9db] bg-white px-3 py-2">{all && <option value="">All patients</option>}{list?.map(x => <option key={x.id} value={x.id}>{x.name} ({x.code})</option>)}</select></label>}>{title}</Title>
    <Load q={q}>{() => p ? <div className="space-y-4"><div className="flex flex-wrap items-center gap-3"><Link to={`/patients/${p.id}`} className="tap font-semibold text-medical hover:underline">Open full record of {p.name}</Link></div>{children(p, q.reload)}</div> : !list.length ? <Panel><Empty>No patients are assigned to you.</Empty></Panel> : all(list)}</Load></>
}
export const LivePage = () => <Hub admitted title="Live monitoring" sub="All your admitted patients. Choose one for the full monitoring view." all={l => <Wall list={l} to={p => `/live?patient=${p.id}`} />}>{p => <><Source p={p} /><Station p={p} /></>}</Hub>
export const VitalHistory = () => <Hub title="Vital history" sub="Stored readings with this patient's own range.">{p => <Graphs id={p.id} />}</Hub>
export function Analytics() {
  const [t, setT] = useState('graphs')
  return <Hub title="Health analytics" sub="Graphs, trend analysis and changes between lab reports.">{p => <><Tabs items={[['graphs', 'Vital graphs'], ['trends', 'AI trends'], ['reports', 'Report comparison']]} value={t} onChange={setT} />{t === 'graphs' ? <Graphs id={p.id} /> : t === 'trends' ? <Trends id={p.id} /> : <Compare id={p.id} />}</>}</Hub>
}
const Compare = ({ id }) => <Load q={useApi(`/patients/${id}/reports`)}>{l => <ReportTrends list={l} empty />}</Load>
export const ReportsPage = () => <Hub title="Medical reports" sub="Newest uploads first. Choose a patient to upload or verify." all={() => <AllReports />}>{p => <Reports p={p} />}</Hub>
function AllReports() {
  const q = useApi('/reports', ['reports-changed'])
  return <Panel><Load q={q}>{l => <Table empty="No reports uploaded yet. Choose a patient above to upload one." head={['Report', 'Patient', 'Type', 'Test date', 'To verify']} rows={l.map(r => ({ key: r.id, cells: [<Link to={`/reports?patient=${r.patient_id}`} className="tap font-semibold break-all text-medical hover:underline">{r.filename}</Link>, <>{r.patient_name}<span className="block text-sm text-soft">{r.patient_code}</span></>, cap(r.category), fmtDay(r.test_date), r.extraction === 'processing' ? <Tag>Reading</Tag> : r.unverified ? <Tag tone="amber">{r.unverified} of {r.results}</Tag> : r.results ? <Tag tone="green">All verified</Tag> : <Tag tone="grey">No results read</Tag>] }))} />}</Load></Panel>
}
export const RecordHub = ({ title, sub, kinds, path }) => <Hub title={title} sub={sub} all={() => <AllRecords kinds={kinds} path={path} />}>{p => <Records p={p} kinds={kinds} />}</Hub>
function AllRecords({ kinds, path }) {
  const q = useApi(`/records?kinds=${kinds.join(',')}`)
  return <Panel><p className="mb-3 text-soft">To add an entry, choose a patient above.</p><Load q={q}>{l => <Table empty="Nothing recorded for your patients yet." head={['Patient', 'Entry', 'Type', 'Recorded']} rows={l.map(r => ({ key: `${r.kind}${r.id}`, cells: [<Link to={`${path}?patient=${r.patient_id}`} className="font-semibold text-medical hover:underline">{r.patient_name}<span className="block text-sm font-normal text-soft">{r.patient_code}</span></Link>, <><b>{r.title}</b>{(r.data.dosage || r.data.frequency) && <span className="block">{[r.data.dosage, r.data.frequency].filter(Boolean).join(', ')}{r.data.end_date && `, until ${fmtDay(r.data.end_date)}`}</span>}{r.details && <span className="block max-w-[60ch] text-soft">{r.details}</span>}</>, KINDS[r.kind], <span className="text-sm">{fmt(r.created_at)}<span className="block text-soft">{r.author}</span></span>] }))} />}</Load></Panel>
}
