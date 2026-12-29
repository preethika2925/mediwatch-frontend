import { useState } from 'react'
import { ago, api, cap, fmt, useApi, useApp, useNow } from '../../lib'
import { Button, Empty, Form, Load, Modal, Panel, Secret, Table, Tag, Title, cx } from '../../ui'
import { VITALS } from '../monitoring/Vitals'

const SENSOR = { ok: ['green', 'Working'], invalid: ['red', 'Invalid'], missing: ['amber', 'No data'], stale: ['grey', 'Stale'] }
const RANK = ['invalid', 'missing', 'stale', 'ok']
const sensorOf = (d, m) => { const s = m.parts.map(k => d.sensors[k]?.state).filter(Boolean); return RANK.find(r => s.includes(r)) }
const health = d => { // one plain answer per device
  if (!d.last_seen) return ['grey', 'Never connected']
  if (!d.online) return ['red', 'Disconnected']
  if (d.kind === 'pager') return ['green', 'Healthy']
  const s = VITALS.map(m => sensorOf(d, m)).filter(Boolean)
  return !s.length ? ['amber', 'Connected, no data'] : s.some(x => x !== 'ok') ? ['amber', 'Check sensors'] : ['green', 'Healthy']
}
const latest = d => d.latest ? VITALS.map(m => { const v = m.parts.map(k => d.latest.values[k]); return v.some(x => x != null) && `${m.name} ${v.map(x => x ?? '--').join('/')} ${m.unit}` }).filter(Boolean).join(', ') : ''

export default function Devices() {
  const { user, toast, confirm } = useApp(), admin = user.role === 'admin', doctor = user.role === 'doctor', q = useApi('/devices', ['device', 'notification']), ps = (useApi((admin || doctor) && '/patients').data || []).filter(p => p.admission_status === 'admitted'), staff = useApi(admin && '/staff').data || [], now = useNow(5000), [add, setAdd] = useState(false), [done, setDone] = useState(null), [log, setLog] = useState(null)
  const map = async (d, v) => {
    const old = d.kind === 'monitor' ? d.patient_name : d.staff_name, to = d.kind === 'monitor' ? ps.find(p => p.id === Number(v))?.name : staff.find(s => s.id === Number(v))?.name
    if (old && !await confirm({ title: `Change ${d.code}?`, body: `${d.code} is used by ${old}. ${to ? `It will move to ${to}.` : 'It will be free.'} ${d.kind === 'monitor' ? 'Make sure the sensors are on the right patient.' : ''}`, action: 'Change mapping', danger: !to })) return
    try { await api(`/devices/${d.id}`, 'PATCH', { [d.kind === 'monitor' ? 'patient_id' : 'staff_id']: v ? Number(v) : null }); toast('Mapping saved') } catch (e) { toast(e.message, true) }
    q.reload()
  }
  const newKey = async d => { if (await confirm({ title: `New key for ${d.code}?`, body: 'The device stops working until the new key is written into its sketch.', action: 'Create new key', danger: true })) try { setDone(await api(`/devices/${d.id}/key`, 'POST')) } catch (e) { toast(e.message, true) } }
  const sub = admin ? 'Register devices and map them. Patient readings are not shown to the administrator.' : doctor ? 'Monitors of your patients, free monitors and your pocket device.' : 'Monitors of your patients and your pocket device.'
  return <><Title sub={sub} action={<span className="flex gap-3"><Button look="quiet" onClick={q.reload}>Refresh</Button>{admin && <Button onClick={() => setAdd(true)}>Register device</Button>}</span>}>{user.role === 'nurse' ? 'Device status' : 'Device management'}</Title>
    <Load q={q}>{l => !l.length ? <Panel><Empty>No devices here yet.</Empty></Panel> : <div className="grid gap-4 xl:grid-cols-2">{l.map(d => { const h = health(d), can = admin || (doctor && d.kind === 'monitor'); return (
      <Panel key={d.id} title={<span className="flex flex-wrap items-center gap-2">{d.code}<Tag tone={h[0]}>{h[1]}</Tag>{d.kind === 'monitor' && <Tag tone={d.simulated ? 'amber' : 'blue'}>{d.simulated ? 'Simulated monitor' : 'Hardware monitor'}</Tag>}</span>} action={<span className="flex gap-3"><Button look="text" small onClick={() => setLog(d)}>Log{d.errors > 0 && ` (${d.errors})`}</Button>{admin && !d.simulated && <Button look="text" small onClick={() => newKey(d)}>New key</Button>}</span>}>
        <dl className="grid gap-x-4 gap-y-3 sm:grid-cols-2">{[['Type', d.kind === 'monitor' ? 'Patient monitor' : 'Pocket alert device'], ['Connection', d.online ? 'Connected' : d.last_seen ? 'Disconnected' : 'Never connected'], ...(d.kind === 'monitor' ? [['Patient', d.patient_name ? `${d.patient_name}, ${d.patient_code}` : 'Not mapped'], ['Room', d.room || 'Not set']] : [['Carried by', d.staff_name || 'Not mapped']]), ['Last contact', d.last_seen ? `${ago(d.last_seen, now)}, ${fmt(d.last_seen)}` : 'Never'], ...(d.kind === 'monitor' ? [['Latest data received', d.last_data_at ? ago(d.last_data_at, now) : 'None']] : [])].map(([k, v]) => <div key={k}><dt className="text-sm text-soft">{k}</dt><dd className="font-semibold">{v}</dd></div>)}</dl>
        {d.kind === 'monitor' && d.patient_id && <div className="mt-4"><p className="mb-2 text-sm text-soft">Sensors</p><ul className="flex flex-wrap gap-2">{VITALS.map(m => { const s = sensorOf(d, m), [tone, text] = !d.online && s ? ['grey', 'Disconnected'] : SENSOR[s] || ['grey', 'No data yet']; return <li key={m.key} className="flex items-center gap-2 rounded-lg border border-line px-2 py-1 text-sm"><m.Icon size={16} className="text-medical" aria-hidden />{m.name}<Tag tone={tone}>{text}</Tag></li> })}</ul>{latest(d) && <p className={cx('mt-3 text-sm', !d.online && 'text-soft')}>{d.online ? '' : 'Before disconnection: '}{latest(d)}{d.latest.source === 'simulated' && '. Simulated values.'}</p>}</div>}
        {can && <label className="mt-4 block font-semibold">{d.kind === 'monitor' ? 'Map to patient' : 'Map to doctor or nurse'}<select value={(d.kind === 'monitor' ? d.patient_id : d.staff_id) ?? ''} onChange={e => map(d, e.target.value)} className="mt-1 w-full rounded-lg border border-[#b9c9db] bg-white px-3 py-2 font-normal"><option value="">Nobody</option>{(d.kind === 'monitor' ? ps.map(p => [p.id, `${p.name} (${p.code})`]) : staff.map(s => [s.id, s.name])).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>}</Panel>) })}</div>}</Load>
    <p className="mt-5 max-w-[80ch] text-soft">The pocket device and monitors are prototypes for a student project, not certified medical equipment.</p>
    {add && <Modal title="Register device" onClose={() => setAdd(false)}><Form one submit="Register device" onCancel={() => setAdd(false)} fields={[{ name: 'type', label: 'Device type', options: [['monitor', 'Patient monitor (ESP32 with sensors)'], ['pager', 'Pocket alert device'], ['sim', 'Simulated patient monitor']], required: true }]} onSubmit={async v => { const r = await api('/devices', 'POST', { kind: v.type === 'pager' ? 'pager' : 'monitor', simulated: v.type === 'sim' }); setAdd(false); setDone(r); q.reload() }} /></Modal>}
    {done && <Secret title="Device sign-in details" rows={[['Device ID', done.code], ['Device key', done.key]]} note="Copy both into the ESP32 sketch now. The key is not shown again. A simulated monitor does not need them." onClose={() => setDone(null)} />}
    {log && <Modal wide title={`Log of ${log.code}`} onClose={() => setLog(null)}><Log id={log.id} /></Modal>}</>
}
const Log = ({ id }) => <Load q={useApi(`/devices/${id}/log`)}>{l => <div className="space-y-6"><section><h3 className="mb-2">Connection and sensor messages</h3><div className="max-h-72 overflow-y-auto px-5"><Table empty="No problems recorded." head={['When', 'What', 'Detail']} rows={l.errors.map(e => ({ key: e.id, cells: [fmt(e.at), cap(e.type), e.detail || ''] }))} /></div></section>
  {l.mappings.length > 0 && <section><h3 className="mb-2">Mapping history</h3><div className="px-5"><Table head={['Used by', 'From', 'To', 'Changed by']} rows={l.mappings.map(m => ({ key: m.id, cells: [m.patient_code || m.staff_name, fmt(m.mapped_at), m.ended_at ? fmt(m.ended_at) : 'Now', m.mapped_by || 'Setup'] }))} /></div></section>}</div>}</Load>
