import { useEffect, useState } from 'react'
import { useReducedMotion } from 'framer-motion'
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useApi } from '../../lib'
import { Button, Empty, Load, Panel, Simulated, Status, Table, Tabs } from '../../ui'
import { VITALS } from '../monitoring/Vitals'

const COLORS = ['#1565C0', '#0E9384'], NAMES = { systolic: 'Systolic', diastolic: 'Diastolic' }
const time = (t, range) => new Date(t).toLocaleString('en-IN', range === 'day' ? { hour: '2-digit', minute: '2-digit' } : { day: '2-digit', month: 'short' })
const full = t => new Date(t).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })

const Mark = ({ cx: x, cy: y, payload, k }) => { // only abnormal points get a marker
  const s = payload[k]?.s
  if (x == null || y == null || !['warning', 'critical'].includes(s)) return null
  return s === 'critical' ? <circle cx={x} cy={y} r="5" fill="#E53935" stroke="#fff" strokeWidth="2" /> : <path d={`M${x} ${y - 6}L${x + 6} ${y + 5}H${x - 6}Z`} fill="#F4B400" stroke="#fff" strokeWidth="1.5" />
}

function VitalChart({ m, data, range }) {
  const [table, setTable] = useState(false), still = useReducedMotion(), [draw, setDraw] = useState(!still)
  useEffect(() => { const t = setTimeout(() => setDraw(false), 900); return () => clearTimeout(t) }, []) // draw once, then stay calm while data refreshes
  const rows = data.points.filter(p => m.parts.some(k => p[k])), bands = m.parts.map(k => data.thresholds[k])
  const gap = { day: 30, week: 180, month: 720 }[range] * 60e3
  const pts = rows.flatMap((r, i) => i && r.t - rows[i - 1].t > gap ? [{ t: rows[i - 1].t + 1 }, r] : [r]) // break the line where nothing was measured
  const spans = []
  rows.forEach((r, i) => {
    const s = m.parts.some(k => r[k]?.s === 'critical') ? 'critical' : m.parts.some(k => r[k]?.s === 'warning') ? 'warning' : null
    if (!s) return
    const last = spans.at(-1), end = rows[i + 1]?.t - r.t < gap ? rows[i + 1].t : r.t + gap / 6
    if (last && last.to === r.t && last.s === s) last.to = end; else spans.push({ from: r.t, to: end, s })
  })
  const all = rows.flatMap(r => m.parts.flatMap(k => r[k] ? [r[k].min, r[k].max] : [])).concat(bands.flatMap(b => b ? [b.low, b.high] : []))
  const lo = Math.min(...all), hi = Math.max(...all), pad = Math.max((hi - lo) * 0.12, 0.3)
  const latest = rows.at(-1)
  return (
    <Panel title={<span className="flex items-center gap-2"><m.Icon size={20} className="text-medical" />{m.name} history</span>} action={<Button look="text" small onClick={() => setTable(!table)}>{table ? 'Show graph' : 'Show table'}</Button>}>
      {!rows.length ? <Empty>No readings in this period.</Empty> : table ? <div className="max-h-72 overflow-y-auto"><Table head={['Time', `Average (${m.unit})`, 'Lowest to highest', 'Status']} rows={[...rows].reverse().map(r => ({ key: r.t, cells: [full(r.t), m.parts.map(k => r[k]?.v ?? '--').join('/'), m.parts.map(k => r[k] ? `${r[k].min} to ${r[k].max}` : '--').join(', '), <Status s={['critical', 'warning', 'unset', 'normal'].find(s => m.parts.some(k => r[k]?.s === s))} />] }))} /></div> : <>
        <p className="mb-2 text-sm text-soft">Latest <b className="num text-lg text-navy">{m.parts.map(k => latest[k]?.v ?? '--').join('/')}</b> {m.unit}{bands.every(Boolean) ? `. Green band: this patient's range, ${bands.map(b => `${b.low}–${b.high}`).join(' and ')}.` : '. The doctor has not set a range yet.'}</p>
        <div className="h-64"><ResponsiveContainer width="100%" height="100%"><LineChart data={pts} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
          <CartesianGrid stroke="#E6EEF7" vertical={false} />
          {bands.map((b, i) => b && <ReferenceArea key={i} y1={b.low} y2={b.high} fill="#16A36A" fillOpacity={0.1} stroke="none" />)}
          {spans.map((s, i) => <ReferenceArea key={`s${i}`} x1={s.from} x2={s.to} fill={s.s === 'critical' ? '#E53935' : '#F4B400'} fillOpacity={0.16} stroke="none" ifOverflow="hidden" />)}
          <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} tickFormatter={t => time(t, range)} tick={{ fill: '#52627A', fontSize: 12 }} stroke="#B9C9DB" minTickGap={40} />
          <YAxis domain={[Math.floor(lo - pad), Math.ceil(hi + pad)]} tick={{ fill: '#52627A', fontSize: 12 }} stroke="none" width={48} />
          <Tooltip content={({ active, payload }) => { const r = payload?.[0]?.payload; return active && r && m.parts.some(k => r[k]) ? <div className="rounded-lg border border-line bg-white px-3 py-2 text-sm shadow-md"><p className="text-soft">{full(r.t)}</p>{m.parts.map(k => r[k] && <p key={k} className="flex items-center gap-2"><b className="num text-base">{r[k].v}</b> {m.unit} {NAMES[k]} <span className="text-soft">({r[k].min} to {r[k].max})</span><Status s={r[k].s} /></p>)}</div> : null }} />
          {m.parts.length > 1 && <Legend iconType="plainline" formatter={v => <span style={{ color: '#0D2340' }}>{v}</span>} />}
          {m.parts.map((k, i) => <Line key={k} name={NAMES[k] || m.name} dataKey={r => r[k]?.v ?? null} stroke={COLORS[i]} strokeWidth={2} dot={({ key, ...d }) => <Mark key={key} {...d} k={k} />} activeDot={{ r: 4 }} isAnimationActive={draw} animationDuration={600} type="monotone" />)}
        </LineChart></ResponsiveContainer></div></>}
    </Panel>
  )
}
export function Graphs({ id }) {
  const [range, setRange] = useState('day'), q = useApi(`/patients/${id}/history?range=${range}`, ['alerts-changed', 'resync'])
  useEffect(() => { const t = setInterval(q.reload, 30e3); return () => clearInterval(t) }, [q.reload])
  return <div className="space-y-4"><div className="flex flex-wrap items-center gap-3"><Tabs items={[['day', 'Last 24 hours'], ['week', 'Last 7 days'], ['month', 'Last 30 days']]} value={range} onChange={setRange} />{q.data?.simulated && <Simulated />}<Button look="quiet" small onClick={q.reload}>Refresh graphs</Button></div>
    <Load q={q}>{d => <div className="grid gap-4 xl:grid-cols-2">{VITALS.map(m => <VitalChart key={m.key} m={m} data={d} range={range} />)}</div>}</Load></div>
}
export function MiniLine({ data, low, high, unit, color = '#1565C0', labels }) {
  const vs = data.map(d => d.v).concat([low, high].filter(x => x != null)), pad = Math.max((Math.max(...vs) - Math.min(...vs)) * 0.15, 0.5)
  return <div className="h-44"><ResponsiveContainer width="100%" height="100%"><LineChart data={data} margin={{ top: 8, right: 16, left: -8, bottom: 0 }}><CartesianGrid stroke="#E6EEF7" vertical={false} />
    {(low != null || high != null) && <ReferenceArea y1={low ?? Math.min(...vs) - pad} y2={high ?? Math.max(...vs) + pad} fill="#16A36A" fillOpacity={0.1} stroke="none" />}
    <XAxis dataKey="t" type={labels ? 'category' : 'number'} domain={['dataMin', 'dataMax']} tickFormatter={t => labels ? t : full(t).split(', ').pop()} tick={{ fill: '#52627A', fontSize: 12 }} stroke="#B9C9DB" minTickGap={40} />
    <YAxis domain={[Math.floor(Math.min(...vs) - pad), Math.ceil(Math.max(...vs) + pad)]} tick={{ fill: '#52627A', fontSize: 12 }} stroke="none" width={48} />
    <Tooltip formatter={v => [`${v} ${unit || ''}`, 'Value']} labelFormatter={t => labels ? t : full(t)} /><Line dataKey="v" stroke={color} strokeWidth={2} dot={labels ? { r: 4, fill: color } : false} isAnimationActive={false} /></LineChart></ResponsiveContainer></div>
}

const dayName = d => new Date(d + 'T00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' })
// series: [key, name, colour]
export function DayBars({ data, series }) {
  return <div className="h-56"><ResponsiveContainer width="100%" height="100%"><BarChart data={data} barGap={2} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}><CartesianGrid stroke="#E6EEF7" vertical={false} />
    <XAxis dataKey="day" tickFormatter={dayName} tick={{ fill: '#52627A', fontSize: 12 }} stroke="#B9C9DB" /><YAxis allowDecimals={false} tick={{ fill: '#52627A', fontSize: 12 }} stroke="none" />
    <Tooltip labelFormatter={dayName} cursor={{ fill: '#EAF4FF' }} /><Legend iconType="square" formatter={v => <span style={{ color: '#0D2340' }}>{v}</span>} />
    {series.map(([k, name, color]) => <Bar key={k} dataKey={k} name={name} fill={color} radius={[4, 4, 0, 0]} maxBarSize={26} isAnimationActive={false} />)}</BarChart></ResponsiveContainer></div>
}
