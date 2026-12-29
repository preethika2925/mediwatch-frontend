// Trend analysis: plain statistics, no AI model. The same calculation as the full version.
import { PARAMS, statusOf } from './params.js'

const mean = a => a.reduce((s, x) => s + x, 0) / a.length
const sd = a => { const m = mean(a); return Math.sqrt(mean(a.map(x => (x - m) ** 2))) }
const median = a => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1] }
const round = v => Math.round(v * 10) / 10

function fit(points) { // least squares line over [hours, value]
  const mx = mean(points.map(p => p[0])), my = mean(points.map(p => p[1]))
  let sxy = 0, sxx = 0, syy = 0
  for (const [x, y] of points) { sxy += (x - mx) * (y - my); sxx += (x - mx) ** 2; syy += (y - my) ** 2 }
  return { slope: sxx ? sxy / sxx : 0, r2: sxx && syy ? sxy ** 2 / (sxx * syy) : 0 }
}

// Smallest change worth mentioning, so tiny drifts are not reported as trends.
const MIN_CHANGE = { heart_rate: 6, systolic: 8, diastolic: 6, resp_rate: 2, spo2: 1.5, temperature: 0.4 }

export function analyseSeries(key, recent, baseline, threshold) {
  const { label, unit } = PARAMS[key]
  if (recent.length < 6) return { param: key, label, unit, enough: false }
  const vals = recent.map(p => p[1]), n = Math.max(2, Math.ceil(vals.length / 10))
  const current = mean(vals.slice(-n)), start = mean(vals.slice(0, n))
  const ref = baseline.length >= 6 ? baseline : vals.slice(0, Math.ceil(vals.length / 2))
  const previous = mean(ref), spread = Math.max(sd(ref), MIN_CHANGE[key] / 3)
  const { slope, r2 } = fit(recent), change = current - start
  const direction = Math.abs(change) >= MIN_CHANGE[key] && r2 >= 0.3 ? (slope > 0 ? 'rising' : 'falling') : 'steady'
  const shifted = Math.abs(current - previous) >= Math.max(2 * spread, MIN_CHANGE[key])
  const last = vals.at(-1), sudden = Math.abs(last - median(vals.slice(0, -1))) >= Math.max(4 * spread, 2 * MIN_CHANGE[key])
  const abnormal = vals.filter(v => ['warning', 'critical'].includes(statusOf(v, threshold))).length
  const repeated = abnormal >= 3
  const name = label === 'SpO2' ? label : label.toLowerCase()
  const s = []
  if (direction !== 'steady') s.push(`${label} has been ${direction}, from about ${round(start)} to ${round(current)} ${unit}.`)
  if (shifted) s.push(`It is ${current > previous ? 'above' : 'below'} the patient's recent baseline of ${round(previous)} ${unit}.`)
  if (sudden) s.push(`The last reading (${round(last)}) is a sudden change from the usual level.`)
  if (repeated) s.push(`${abnormal} of ${vals.length} intervals were outside the configured range.`)
  if (!s.length) s.push(`No notable change in ${name}.`)
  return { param: key, label, unit, enough: true, previous: round(previous), current: round(current), min: round(Math.min(...vals)), max: round(Math.max(...vals)),
    slope: Math.round(slope * 100) / 100, direction, shifted, sudden, repeated, concern: direction !== 'steady' || shifted || sudden || repeated, summary: s.join(' ') }
}

