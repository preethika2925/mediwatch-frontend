import { useState } from 'react'
import { api, useApp } from '../../lib'
import { Button, Panel, Problem, Table } from '../../ui'

const LIMITS = [['heart_rate', 'Heart rate (BPM)'], ['systolic', 'Systolic pressure (mmHg)'], ['diastolic', 'Diastolic pressure (mmHg)'], ['resp_rate', 'Respiratory rate (breaths/min)'], ['spo2', 'SpO2 (%)'], ['temperature', 'Body temperature (°C)']], COLS = ['crit_low', 'low', 'high', 'crit_high']
export default function Limits({ p, reload }) {
  const { toast } = useApp(), [v, set] = useState(() => Object.fromEntries(LIMITS.map(([k]) => [k, Object.fromEntries(COLS.map(c => [c, p.thresholds[k]?.[c] ?? '']))]))), [err, setErr] = useState(null)
  const save = async e => { e.preventDefault(); setErr(null)
    const body = {}
    for (const [k, label] of LIMITS) { const x = COLS.map(c => v[k][c]); if (x.every(y => y === '')) continue; if (x.some(y => y === '')) return setErr(`${label}: fill in all four limits or leave all four empty`); body[k] = Object.fromEntries(COLS.map(c => [c, Number(v[k][c])])) }
    try { await api(`/patients/${p.id}/thresholds`, 'PUT', body); toast('Monitoring limits saved'); reload() } catch (x) { setErr(x.message) } }
  return <div className="space-y-5"><Panel title={`Monitoring limits for ${p.name}`}><p className="mb-4 max-w-[75ch] text-soft">Set these for this patient. There are no built-in defaults: a parameter without limits is shown but never raises an alert. Outside low or high gives a warning after two readings in a row. Outside the critical limits gives an immediate critical alert.</p>
    <form onSubmit={save} className="space-y-4"><Table head={['Parameter', 'Critical below', 'Low', 'High', 'Critical above']} rows={LIMITS.map(([k, l]) => ({ key: k, cells: [<b>{l}</b>, ...COLS.map(c => <input type="number" inputMode="decimal" step="0.1" aria-label={`${l} ${c}`} value={v[k][c]} onChange={e => set(o => ({ ...o, [k]: { ...o[k], [c]: e.target.value } }))} className="num w-24 rounded-lg border border-[#b9c9db] px-2 py-1.5" />)] }))} /><Problem>{err}</Problem><Button type="submit">Save limits</Button></form></Panel>
    {p.device?.simulated && <SensorTest p={p} />}</div>
}

const TESTS = [['critical', 'Critical reading'], ['warning', 'Warning reading'], ['missing', 'Missing reading'], ['invalid', 'Invalid reading'], ['stale', 'Stale reading'], ['disconnect', 'Device disconnection'], ['normal', 'Back to normal']]
function SensorTest({ p }) {
  const { toast } = useApp(), [param, setParam] = useState('heart_rate'), [mode, setMode] = useState('critical'), box = 'w-full rounded-lg border border-[#b9c9db] bg-white px-3 py-2.5'
  const run = () => api(`/patients/${p.id}/simulate`, 'POST', { param, mode }).then(r => toast(mode === 'normal' ? 'Simulator is back to normal' : `Test started. It ends by itself after ${r.seconds} seconds.`), e => toast(e.message, true))
  return <Panel title="Test with simulated readings"><p className="mb-4 max-w-[75ch] text-soft">This patient is on a simulated monitor, so you can check how the system reacts. Critical alerts appear within 5 seconds and warnings within 10. A stale reading or a disconnection is noticed after 30 to 60 seconds, but blood pressure takes 15 minutes to become stale and temperature 5, because those sensors measure less often.</p>
    <div className="grid items-end gap-4 sm:grid-cols-3"><label className="font-semibold">Test<select value={mode} onChange={e => setMode(e.target.value)} className={box}>{TESTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label><label className="font-semibold">Parameter<select value={param} onChange={e => setParam(e.target.value)} className={box}>{LIMITS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label><Button look={mode === 'normal' ? 'quiet' : 'danger'} onClick={run}>Start test</Button></div></Panel>
}
