// Simulated monitors, alerts and notifications, following the same rules as the full version.
import { KEYS, PARAMS, OFFLINE_SECONDS, statusOf, validate } from './params.js'
import { add, emit, get, nextCode, now, touch, tx } from './store.js'
import { pastReadings } from './seed.js'
import { clean } from './values.js'

const STEP = { heart_rate: 1.2, systolic: 1.2, diastolic: 0.9, resp_rate: 0.35, spo2: 0.2, temperature: 0.03 }
const START = { heart_rate: 78, systolic: 120, diastolic: 77, resp_rate: 16, spo2: 97.5, temperature: 36.8 }
export const MODES = ['normal', 'warning', 'critical', 'missing', 'invalid', 'stale', 'disconnect']
const team = p => [p.doctor_id, p.nurse_id], everyone = p => [p.doctor_id, p.nurse_id, p.user_id]
export const where = p => `${p.name}, ${p.code}, room ${p.room || 'not set'}`
const secondsAgo = iso => (Date.now() - new Date(iso)) / 1000

// ---- Notifications ----
export const CATEGORIES = { critical: 'Critical emergency alerts', warning: 'Warning alerts', emergency_update: 'Emergency updates', admission: 'Admissions', discharge: 'Discharges', report_new: 'New medical reports', report_verify: 'Report verification', doctor_assignment: 'Doctor assignment', nurse_assignment: 'Nurse assignment', device_offline: 'Hardware disconnection', data_missing: 'Monitoring data unavailable', care_update: 'Patient care updates', registration: 'New registrations', appointment: 'Appointments', room: 'Room allocation' }
export function notify(db, ids, n) {
  for (const id of new Set(ids.filter(Boolean))) {
    if (n.quietMinutes && db.notifications.some(x => x.user_id === id && x.category === n.category && x.patient_id === (n.patientId ?? null) && x.title === n.title && secondsAgo(x.created_at) < n.quietMinutes * 60)) continue
    emit([id], 'notification', add('notifications', { user_id: id, patient_id: n.patientId ?? null, category: n.category, severity: n.severity || 'info', title: n.title, body: n.body, link: n.link ?? null, created_at: now(), read_at: null }))
  }
}
export const notifyDesk = (db, n) => notify(db, db.users.filter(u => u.role === 'receptionist' && u.active).map(u => u.id), n)

// ---- Readings ----
export function latestOf(db, pid) {
  const rows = db.readings[pid] || [], values = {}, times = {}, cut = Date.now() - 864e5
  let newest = 0
  for (let i = rows.length - 1; i >= 0 && rows[i][0] > cut && Object.keys(values).length < KEYS.length; i--) KEYS.forEach((k, j) => { if (values[k] == null && rows[i][j + 1] != null) { values[k] = rows[i][j + 1]; times[k] = new Date(rows[i][0]).toISOString(); newest = Math.max(newest, rows[i][0]) } })
  return newest ? { ts: new Date(newest).toISOString(), source: 'simulated', values, times } : null
}
const statuses = (values, t) => Object.fromEntries(KEYS.map(k => [k, statusOf(values?.[k], t[k])]))
export function snapshot(db, p) {
  const latest = latestOf(db, p.id), thresholds = db.thresholds[p.id], d = db.devices.find(x => x.patient_id === p.id)
  return { latest, thresholds, device: d ? { code: d.code, online: d.online, last_seen: d.last_seen, last_data_at: d.last_data_at, simulated: d.simulated, sensors: d.sensors } : null, status: statuses(latest?.values, thresholds) }
}
const logDevice = (id, type, detail = null) => add('errors', { device_id: id, type, detail, at: now() })
const PROBLEM = { invalid: 'is sending invalid readings', missing: 'has no reading', stale: 'has stopped updating' }
function sensorProblem(db, d, p, k, state, reason) {
  logDevice(d.id, `${state} reading`, `${PARAMS[k].label}${reason ? `: ${reason}` : ''}`)
  notify(db, team(p), { category: 'data_missing', severity: 'warning', patientId: p.id, title: `${['systolic', 'diastolic'].includes(k) ? 'Blood pressure' : PARAMS[k].label} sensor ${PROBLEM[state]}`, body: `${where(p)}. Check the patient and the sensor.`, link: `/patients/${p.id}/live`, quietMinutes: 5 })
}
function ingest(db, d, p, body) {
  const { values, rejected, missing } = validate(body), at = now(), ok = Object.keys(values), t = db.thresholds[p.id], status = statuses(values, t)
  const patch = { ...Object.fromEntries(ok.map(k => [k, { state: 'ok', at }])), ...Object.fromEntries(missing.map(k => [k, { state: 'missing', at }])), ...Object.fromEntries(Object.entries(rejected).map(([k, reason]) => [k, { state: 'invalid', at, reason }])) }
  const before = d.sensors
  d.sensors = { ...d.sensors, ...patch }; d.last_seen = at; if (ok.length) d.last_data_at = at
  if (!d.online) { d.online = true; logDevice(d.id, 'reconnected'); emit(everyone(p), 'device', { patientId: p.id, online: true }) }
  if (ok.length) db.readings[p.id].push([Date.now(), ...KEYS.map(k => values[k] ?? null)])
  emit(everyone(p), 'vitals', { patientId: p.id, ts: at, source: 'simulated', values, status, sensors: patch })
  for (const [k, s] of Object.entries(patch)) if (s.state !== 'ok' && before[k]?.state !== s.state) sensorProblem(db, d, p, k, s.state, s.reason)
  for (const k of ok) {
    const key = `${p.id}:${k}`, last = db.lastStatus[key]; db.lastStatus[key] = status[k]
    if (status[k] === 'critical' || (status[k] === 'warning' && ['warning', 'critical'].includes(last))) raise(db, p, k, values[k], t[k], status[k])
  }
}

// ---- Alerts ----
const signedIn = (db, id) => db.presence[id] && secondsAgo(db.presence[id]) < 75
export const log = (alertId, event, userId = null, detail = null) => add('alertHistory', { alert_id: alertId, event, user_id: userId, detail, at: now() })
export function alertView(db, a) {
  const p = get('patients', a.patient_id), name = id => get('users', id)?.name ?? null
  return { ...a, label: PARAMS[a.param].label, unit: PARAMS[a.param].unit, patient_code: p.code, patient_name: p.name, patient_user: p.user_id, now_doctor: p.doctor_id, now_nurse: p.nurse_id, doctor_name: name(a.doctor_id), nurse_name: name(a.nurse_id), ack_name: name(a.ack_by), resolved_name: name(a.resolved_by) }
}
export const changed = (db, a) => { const p = get('patients', a.patient_id); emit(everyone(p), 'alerts-changed', { id: a.id }) }
function setDelivery(db, a, x, status, error = null) {
  if (x.status === 'delivered' || (x.status === status && x.error === error)) return
  Object.assign(x, { status, error, updated_at: now() }); log(a.id, status, x.user_id, `Dashboard${error ? `: ${error}` : ''}`)
  const all = db.deliveries.filter(y => y.alert_id === a.id).map(y => y.status)
  if (!['acknowledged', 'resolved'].includes(a.status)) a.status = all.includes('delivered') ? 'delivered' : all.includes('sent') ? 'sent' : 'pending'
}
// "Delivered" is only recorded when a signed-in tab of that person really showed the alert.
function deliver(db, a, only) {
  for (const x of db.deliveries.filter(y => y.alert_id === a.id && y.status !== 'delivered' && (!only || y.user_id === only))) {
    if (signedIn(db, x.user_id)) { setDelivery(db, a, x, 'sent'); emit([x.user_id], 'alert', alertView(db, a)) } else setDelivery(db, a, x, 'pending', 'Not signed in')
  }
  if (a.status === 'created') a.status = 'pending'
}
const addDeliveries = (db, a, ids) => { for (const id of new Set(ids.filter(Boolean))) if (!db.deliveries.some(x => x.alert_id === a.id && x.user_id === id)) add('deliveries', { alert_id: a.id, user_id: id, channel: 'dashboard', status: 'created', error: null, updated_at: now() }) }
function raise(db, p, param, reading, t, severity) {
  if (db.alerts.some(a => a.patient_id === p.id && a.param === param && !a.resolved_at && (severity === 'warning' || a.severity === severity))) return
  const a = add('alerts', { code: nextCode(`EVT-${new Date().getFullYear()}`, 4), patient_id: p.id, param, reading, ref_low: t.low, ref_high: t.high, severity, source: 'simulated', room: p.room, doctor_id: p.doctor_id, nurse_id: p.nurse_id, detected_at: now(), status: 'created', ack_by: null, ack_at: null, ack_via: null, resolved_by: null, resolved_at: null })
  log(a.id, 'created'); addDeliveries(db, a, team(p)); deliver(db, a)
  const { label, unit } = PARAMS[param]
  notify(db, team(p), { category: severity, severity, patientId: p.id, title: `${severity === 'critical' ? 'Critical' : 'Warning'}: ${label} ${reading} ${unit}`, body: `${where(p)}. Configured range ${t.low} to ${t.high}. Simulated reading.`, link: `/alerts/${a.id}` })
  notify(db, [p.user_id], { category: severity, severity: 'warning', patientId: p.id, title: `${label} is outside your set range`, body: `The reading was ${reading} ${unit}. Your care team is shown this alert. Simulated reading.`, link: `/alerts/${a.id}` })
  changed(db, a)
}
const waiting = db => db.alerts.filter(a => !a.ack_at && !a.resolved_at)
export function handOver(db, pid, ids) { for (const a of waiting(db).filter(x => x.patient_id === pid)) { addDeliveries(db, a, ids); deliver(db, a); changed(db, a) } }

// ---- Sensor tests from the Monitoring limits tab ----
export function simulate(db, d, mode, param, t) {
  const s = db.sim[d.id] ||= {}, seconds = { normal: 0, warning: 45, critical: 45, missing: 60, invalid: 60, stale: PARAMS[param].stale + 60, disconnect: 60 }[mode]
  if (mode === 'normal') { delete s.test; return 0 }
  let target
  if (mode === 'critical') target = param === 'spo2' ? t.crit_low - 3 : t.crit_high + Math.max((t.high - t.low) * 0.15, 0.4)
  if (mode === 'warning') target = t.high < t.crit_high ? (t.high + t.crit_high) / 2 : (t.low + t.crit_low) / 2
  s.test = { mode, param, target, until: Date.now() + seconds * 1000 }
  return seconds
}

function thin(db, pid) { // full detail for an hour, then one normal reading per five minutes; abnormal ones are all kept
  const t = db.thresholds[pid], hour = Date.now() - 3600e3, month = Date.now() - 31 * 864e5
  let bucket = null
  db.readings[pid] = db.readings[pid].filter(r => {
    if (r[0] < month) return false
    if (r[0] > hour) return true
    const b = Math.floor(r[0] / 300e3), odd = KEYS.some((k, j) => ['warning', 'critical'].includes(statusOf(r[j + 1], t[k])))
    if (b === bucket && !odd) return false
    bucket = b; return true
  })
}
export function tick(force) {
  return tx(db => {
    if (!force && Date.now() - db.lastTick < 4500) return // another tab has just done it
    touch(); db.lastTick = Date.now(); db.ticks = (db.ticks || 0) + 1
    for (const d of db.devices.filter(x => x.simulated && x.patient_id)) {
      const p = get('patients', d.patient_id); if (p.admission_status !== 'admitted') continue
      const s = db.sim[d.id] ||= {}, rows = db.readings[p.id]
      if (!s.home || s.patient !== p.id) { const last = latestOf(db, p.id)?.values || {}; s.home = Object.fromEntries(KEYS.map(k => [k, last[k] ?? START[k]])); s.v = { ...s.home }; if (s.patient && s.patient !== p.id) delete s.test; s.patient = p.id }
      const gap = rows.length ? Date.now() - rows.at(-1)[0] : 0 // the website was closed: continue the simulated story
      if (gap > 30 * 60e3) rows.push(...pastReadings(Math.max(rows.at(-1)[0] + 20 * 60e3, Date.now() - 30 * 864e5), Date.now(), KEYS.map(k => s.home[k])))
      if (s.test && Date.now() > s.test.until) delete s.test
      const test = s.test, body = {}
      if (test?.mode === 'disconnect') {
        if (d.online && secondsAgo(d.last_seen) > OFFLINE_SECONDS) {
          d.online = false; logDevice(d.id, 'disconnected', `No message for ${OFFLINE_SECONDS} seconds`)
          emit(everyone(p), 'device', { patientId: p.id, patientName: p.name, room: p.room, code: d.code, online: false })
          notify(db, team(p), { category: 'device_offline', severity: 'warning', patientId: p.id, title: `Monitor ${d.code} is disconnected`, body: `${where(p)}. No readings are arriving. Check the patient and the device.`, link: `/patients/${p.id}/live` })
        }
        continue
      }
      for (const k of KEYS) {
        s.v[k] += (s.home[k] - s.v[k]) * 0.15 + (Math.random() - 0.5) * 2 * STEP[k]
        const mine = test?.param === k
        if (mine && test.target != null) s.v[k] = test.target + (Math.random() - 0.5) * 0.2 * STEP[k]
        else if (Math.abs(s.v[k] - s.home[k]) > 12 * STEP[k]) s.v[k] = s.home[k]
        if (mine && test.mode === 'stale') continue
        body[k] = mine && test.mode === 'missing' ? null : mine && test.mode === 'invalid' ? 999 : clean(k, s.v[k])
      }
      ingest(db, d, p, body)
      for (const k of KEYS) if (d.sensors[k]?.state === 'ok' && secondsAgo(d.sensors[k].at) > PARAMS[k].stale) { d.sensors[k] = { state: 'stale', at: d.sensors[k].at }; emit(everyone(p), 'device', { patientId: p.id, online: true }); sensorProblem(db, d, p, k, 'stale') }
      if (db.ticks % 60 === 1) thin(db, p.id)
    }
  }, true)
}
export const present = (userId, on = true) => tx(db => {
  if (!on) { touch(); delete db.presence[userId]; return }
  if (db.presence[userId] && secondsAgo(db.presence[userId]) < 15) return
  touch(); const fresh = !signedIn(db, userId); db.presence[userId] = now()
  if (fresh) for (const a of waiting(db)) deliver(db, a, userId)
}, true)
export const confirmShown = (alertId, userId) => tx(db => {
  const a = get('alerts', alertId), x = db.deliveries.find(y => y.alert_id === alertId && y.user_id === userId)
  if (a && x && x.status !== 'delivered') { setDelivery(db, a, x, 'delivered'); changed(db, a) }
})
