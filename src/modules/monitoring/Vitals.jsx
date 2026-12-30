import { Gauge, HeartPulse, Thermometer, Wind, Droplets } from 'lucide-react'
import { motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import { fmt, ago, current, dataState, useNow } from '../../lib'
import { STATUS, Status, Tag, cx } from '../../ui'

export const VITALS = [
  { key: 'heart_rate', name: 'Heart rate', unit: 'BPM', Icon: HeartPulse, parts: ['heart_rate'] },
  { key: 'bp', name: 'Blood pressure', unit: 'mmHg', Icon: Gauge, parts: ['systolic', 'diastolic'] },
  { key: 'resp_rate', name: 'Respiratory rate', unit: 'breaths/min', Icon: Wind, parts: ['resp_rate'] },
  { key: 'spo2', name: 'SpO2', unit: '%', Icon: Droplets, parts: ['spo2'] },
  { key: 'temperature', name: 'Body temperature', unit: '°C', Icon: Thermometer, parts: ['temperature'] }
]
const ORDER = ['critical', 'warning', 'unset', 'normal', 'none']
export const vitalStatus = (p, m) => { const s = m.parts.map(k => p.status?.[k] || 'none'); return ORDER.find(o => s.includes(o)) }
export const vitalValue = (p, m) => { const v = m.parts.map(k => p.latest?.values?.[k]); return v.every(x => x == null) ? '--' : v.map(x => x ?? '--').join('/') }
const range = (p, m) => { const t = m.parts.map(k => p.thresholds?.[k]); return t.some(x => !x) ? 'Range not set by doctor' : `Range ${t.map(x => `${x.low}–${x.high}`).join(' / ')}` }

const STATES = ['disconnected', 'invalid', 'nodata', 'stale', 'live']
export const vitalState = (p, m, now) => { const s = m.parts.map(k => dataState(p, k, now)); return STATES.find(x => s.includes(x)) }
// What the badge says: a problem with the data wins over "normal", but never hides a critical value.
export const shown = (p, m, now) => { const s = vitalStatus(p, m), d = vitalState(p, m, now); return d === 'live' || s === 'critical' ? s : d }
const FOOT = { disconnected: 'Disconnected', invalid: 'Sensor fault', nodata: 'No reading from sensor', stale: 'Not updating' }

export function VitalCard({ p, m, now, className }) {
  const d = vitalState(p, m, now), s = shown(p, m, now), at = p.latest?.times?.[m.parts[0]], live = d === 'live'
  return (
    <motion.article initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} whileHover={{ y: -2 }} transition={{ duration: 0.2 }} className={cx('relative flex flex-col justify-between overflow-hidden rounded-2xl border bg-white p-3 shadow-[0_2px_10px_#0d23400d] sm:p-4', s === 'critical' ? 'border-crit ring-2 ring-crit/30' : 'border-line', className)} aria-label={m.name}>
      <span className="absolute inset-y-0 left-0 w-1.5" style={{ background: STATUS[s].line }} />
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 pl-2"><h3 className="flex items-center gap-1.5 text-[.95rem] leading-tight sm:gap-2 sm:text-base"><m.Icon size={22} className="shrink-0 text-medical" aria-hidden />{m.name}</h3><Status s={s} /></div>
      <p className="my-2 pl-2"><span className={cx('num text-4xl font-extrabold sm:text-5xl', s === 'critical' ? 'text-crit' : live ? 'text-navy' : 'text-[#8794a6]')}>{vitalValue(p, m)}</span> <span className="text-soft">{m.unit}</span></p>
      <div className="flex flex-wrap items-center justify-between gap-x-3 pl-2 text-sm text-soft"><span>{range(p, m)}</span>
        <span className="flex items-center gap-1.5" title={at ? fmt(at) : ''}><i className={cx('size-2 rounded-full', live ? 'bg-ok' : 'bg-slate')} />{live ? `Live, ${ago(at, now)}` : `${FOOT[d]}${at ? `, last ${ago(at, now)}` : ''}`}</span></div>
    </motion.article>
  )
}

const Site = ({ x, y, Icon, color, beat }) => <g><circle cx={x} cy={y} r="17" fill="#fff" stroke={color} strokeWidth="2.5" /><g className={beat ? 'beat' : ''}><Icon x={x - 10} y={y - 10} width="20" height="20" color="#1565C0" /></g></g>

function Bed({ p, now }) {
  const by = k => VITALS.find(v => v.key === k), c = k => STATUS[shown(p, by(k), now)].line, live = k => vitalState(p, by(k), now) === 'live'
  const hr = p.latest?.values?.heart_rate
  const wire = (d, k) => <path d={d} fill="none" stroke={c(k)} strokeWidth="2.5" className={live(k) ? 'flow' : ''} />
  return (
    <svg viewBox="0 0 460 300" className="mx-auto block w-full max-w-xl short:max-w-sm" role="img" aria-label="Patient on a hospital bed, connected to five monitors" style={{ '--beat': `${60 / (hr || 60)}s` }}>
      <rect x="14" y="272" width="432" height="4" rx="2" fill="#D9E4F0" />
      {/* bed frame */}
      <rect x="42" y="136" width="12" height="118" rx="6" fill="#0D2340" /><rect x="406" y="176" width="12" height="78" rx="6" fill="#0D2340" />
      <rect x="48" y="226" width="364" height="12" rx="6" fill="#1565C0" />
      <circle cx="74" cy="262" r="10" fill="#0D2340" /><circle cx="386" cy="262" r="10" fill="#0D2340" /><circle cx="74" cy="262" r="4" fill="#fff" /><circle cx="386" cy="262" r="4" fill="#fff" />
      <rect x="70" y="236" width="8" height="18" fill="#64748B" /><rect x="382" y="236" width="8" height="18" fill="#64748B" />
      <rect x="54" y="206" width="352" height="22" rx="9" fill="#fff" stroke="#B9D3EE" strokeWidth="2" />
      {/* pillow, patient, blanket */}
      <path d="M60 206c-4-20 4-34 22-34h48c14 0 18 12 14 34z" fill="#fff" stroke="#B9D3EE" strokeWidth="2" />
      <path d="M136 206c0-24 14-36 40-38 34-2 50 6 60 14v24z" fill="#8FC1F2" />
      <circle cx="116" cy="164" r="25" fill="#C98F68" /><path d="M91 166c-3-20 10-34 28-32 9 1 14 5 17 10-14-2-26 4-32 12-3 5-6 9-13 10z" fill="#2B2320" />
      <path d="M121 164q4 3 8 0" stroke="#5b3a26" strokeWidth="2" fill="none" strokeLinecap="round" /><path d="M120 177q5 3 9 0" stroke="#5b3a26" strokeWidth="2" fill="none" strokeLinecap="round" />
      <path d="M214 206c2-22 18-32 48-32 30 0 44 12 70 12 26-2 34-10 46-6 14 4 18 14 18 26z" fill="#1565C0" /><path d="M214 206c2-22 18-32 40-32l-10 32z" fill="#EAF4FF" />
      <path d="M170 186c18 12 44 14 74 10" stroke="#C98F68" strokeWidth="12" fill="none" strokeLinecap="round" /><rect x="176" y="182" width="24" height="17" rx="4" fill="#0D2340" transform="rotate(14 188 190)" />
      {/* wires: forehead, upper arm, heart, chest, fingertip */}
      {wire('M106 140 C100 100 60 60 0 60', 'temperature')}{wire('M186 198 C160 246 80 200 0 236', 'bp')}{wire('M176 172 C176 120 230 90 230 0', 'heart_rate')}
      {wire('M212 176 C250 110 380 60 460 60', 'resp_rate')}{wire('M248 196 C300 150 400 150 460 236', 'spo2')}
      <Site x={62} y={77} Icon={Thermometer} color={c('temperature')} /><Site x={26} y={228} Icon={Gauge} color={c('bp')} />
      <Site x={222} y={64} Icon={HeartPulse} color={c('heart_rate')} beat={live('heart_rate') && hr} /><Site x={350} y={86} Icon={Wind} color={c('resp_rate')} /><Site x={378} y={168} Icon={Droplets} color={c('spo2')} />
    </svg>
  )
}

export function Station({ p }) {
  const now = useNow(), card = (k, area) => <div className={cx('flex', area)}><VitalCard p={p} m={VITALS.find(v => v.key === k)} now={now} className="w-full" /></div>
  return (
    <div className="grid gap-3 min-[350px]:grid-cols-2 sm:gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_minmax(0,1fr)] xl:grid-rows-2">
      {card('temperature', 'xl:col-start-1 xl:row-start-1')}{card('bp', 'xl:col-start-1 xl:row-start-2')}
      {card('resp_rate', 'xl:col-start-3 xl:row-start-1')}{card('spo2', 'xl:col-start-3 xl:row-start-2')}
      <div className="order-first flex flex-col min-[350px]:col-span-2 xl:order-none xl:col-span-1 xl:col-start-2 xl:row-span-2 xl:row-start-1">{card('heart_rate')}<div className="ecg-paper flex-1 rounded-b-2xl"><Bed p={p} now={now} /></div></div>
    </div>
  )
}

// One small card per patient, for watching a whole ward
export function Wall({ list, to }) {
  const now = useNow(5000)
  return <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">{list.map(p => { const s = current(p, now); return <Link key={p.id} to={to(p)} className={cx('block rounded-2xl border bg-white p-4 transition-shadow hover:shadow-md', s === 'critical' ? 'border-crit ring-2 ring-crit/30' : 'border-line')}>
    <div className="mb-3 flex items-start justify-between gap-2"><span><b className="block text-lg leading-tight">{p.name}</b><span className="text-sm text-soft">{p.code}, room {p.room || 'not set'}</span>{p.latest?.source === 'simulated' && <span className="mt-1 block"><Tag tone="amber">Simulated data</Tag></span>}</span><Status s={s} /></div>
    <dl className="grid grid-cols-3 gap-x-2 gap-y-3">{VITALS.map(m => { const x = shown(p, m, now), live = vitalState(p, m, now) === 'live'; return <div key={m.key}><dt className="flex items-center gap-1 text-sm text-soft"><m.Icon size={14} aria-hidden />{{ heart_rate: 'Heart', bp: 'BP', resp_rate: 'Resp.', spo2: 'SpO2', temperature: 'Temp.' }[m.key]}</dt><dd className={cx('num text-2xl font-extrabold', x === 'critical' ? 'text-crit' : x === 'warning' ? 'text-warnink' : live ? '' : 'text-[#8794a6]')}>{vitalValue(p, m)}</dd></div> })}</dl></Link> })}</div>
}
