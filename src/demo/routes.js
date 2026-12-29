// Every request the pages make, answered in this browser from the demonstration data.
// These role checks make the demonstration behave correctly. They are not security: that needs a real server.
import { z } from 'zod'
import { KEYS, PARAMS, statusOf } from './params.js'
import { analyseSeries } from './trends.js'
import { CATEGORIES, MODES, alertView, changed, handOver, latestOf, log, notify, notifyDesk, simulate, snapshot, where } from './monitor.js'
import { add, emit, get, nextCode, now } from './store.js'
import { localDay } from './seed.js'

export class Fail extends Error { constructor(status, msg, keep) { super(msg); this.status = status; this.keep = keep } }
export const need = (x, msg = 'Not found') => { if (!x) throw new Fail(404, msg); return x }
const pick = (o, keys) => Object.fromEntries(keys.map(k => [k, o[k] ?? null]))

// ---- Input checks, the same as in the full version ----
const text = (max = 200) => z.string().trim().min(1).max(max), opt = (max = 200) => z.string().trim().max(max).optional().nullable().transform(v => v || null)
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a valid date').refine(s => !Number.isNaN(Date.parse(s)), 'Use a valid date'), optDay = z.union([day, z.literal(''), z.null()]).optional().transform(v => v || null)
const optId = z.number().int().positive().nullable().optional(), password = z.string().min(8, 'Use at least 8 characters').max(72)
const ageOf = dob => { const d = new Date(dob), n = new Date(); return n.getFullYear() - d.getFullYear() - (n < new Date(n.getFullYear(), d.getMonth(), d.getDate()) ? 1 : 0) }
const person = {
  name: text(100), dob: day.refine(s => new Date(s) <= new Date() && ageOf(s) < 130, 'Check the date of birth'), gender: z.enum(['Female', 'Male', 'Other']),
  email: z.union([z.email('Use a valid email address'), z.literal(''), z.null()]).optional().transform(v => v || null), phone: text(20).regex(/^[+\d\s-]{7,20}$/, 'Use a valid phone number'), address: opt(300), emergency_contact: opt(120),
  blood_group: z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', '']).optional().nullable().transform(v => v || null), medical_history: opt(2000)
}
const S = {
  register: z.object({ ...person, password }), admit: z.object({ ...person, room: opt(20), doctor_id: optId, nurse_id: optId, admission_date: optDay, admission_reason: opt(300) }),
  stay: z.object({ admission_date: day, admission_reason: opt(300), room: opt(20), doctor_id: optId, nurse_id: optId }),
  record: z.object({ kind: z.string(), title: text(160), details: opt(4000), data: z.object({ dosage: opt(80), frequency: opt(80), start_date: optDay, end_date: optDay, date: optDay }).partial().default({}) }),
  band: z.object({ low: z.number(), high: z.number(), crit_low: z.number(), crit_high: z.number() }).refine(b => b.crit_low <= b.low && b.low < b.high && b.high <= b.crit_high, 'Limits must run in order: critical low, low, high, critical high'),
  result: z.object({ name: text(100), value: text(40), unit: opt(30), ref_low: z.number().nullable().optional(), ref_high: z.number().nullable().optional() }),
  room: z.object({ number: text(20), ward: opt(60), capacity: z.number().int().min(1).max(50) }),
  report: z.object({ category: z.enum(['blood', 'urine', 'ecg', 'laboratory', 'diagnostic']), test_date: day })
}

// ---- Who sees what ----
const DOCTOR = ['condition', 'surgery', 'treatment', 'medication', 'allergy', 'clinical_note', 'observation', 'lifestyle', 'diet'], NURSE = ['nursing_observation', 'care_record']
const READ = { doctor: [...DOCTOR, ...NURSE], nurse: ['medication', 'allergy', ...NURSE], patient: ['condition', 'surgery', 'treatment', 'medication', 'allergy', 'lifestyle', 'diet'] }, WRITE = { doctor: DOCTOR, nurse: NURSE }
const CLINICAL = ['doctor', 'nurse', 'patient'], isClinical = u => CLINICAL.includes(u.role)
const BASIC = ['id', 'code', 'name', 'dob', 'gender', 'phone', 'address', 'emergency_contact', 'room', 'admission_date', 'admission_status', 'discharge_date', 'doctor_id', 'nurse_id'], FULL = [...BASIC, 'email', 'blood_group', 'admission_reason', 'simulated']
const nameOf = id => get('users', id)?.name ?? null
const sees = (u, p) => ({ doctor: p.doctor_id === u.id, nurse: p.nurse_id === u.id, patient: p.user_id === u.id })[u.role] ?? true
const view = (p, role) => ({ ...pick(p, CLINICAL.includes(role) ? FULL : BASIC), doctor_name: nameOf(p.doctor_id), nurse_name: nameOf(p.nurse_id), age: ageOf(p.dob) })
const full = (db, p, u) => ({ ...view(p, u.role), ...(isClinical(u) ? snapshot(db, p) : {}) })
export const me = u => pick(u, ['id', 'code', 'role', 'name', 'email', 'phone', 'department', 'must_change'])
export const audit = (userId, patientId, action, detail = {}, record = []) => add('audit', { user_id: userId ?? null, patient_id: patientId ?? null, action, detail, record_type: record[0] ?? (patientId ? 'patient' : null), record_id: String(record[1] ?? patientId ?? '') || null, at: now() })
const viewed = (db, u, pid, action, record = ['patient', pid]) => { if (u.role !== 'patient' && !db.audit.some(a => a.user_id === u.id && a.patient_id === pid && a.action === action && a.record_id === String(record[1]) && Date.now() - new Date(a.at) < 600e3)) audit(u.id, pid, action, {}, record) }
const tempPassword = () => { const c = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'; return Array.from(crypto.getRandomValues(new Uint8Array(12)), x => c[x % c.length]).join('') }
const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join('')
const recent = (a, b) => b.localeCompare(a), byNew = k => (a, b) => recent(a[k], b[k]) || b.id - a.id

// ---- Stays: room, staff and admission always change together ----
const patientLink = p => `/patients/${p.id}`
const desk = (db, p, category, title, body = `${p.name}, ${p.code}.`) => notifyDesk(db, { category, title, body, patientId: p.id, link: `/patients?search=${p.code}` })
function staffCheck(b) { for (const r of ['doctor', 'nurse']) { const id = b[`${r}_id`], u = id && get('users', id); if (id && !(u?.role === r && u.active)) throw new Fail(400, `Choose an active ${r}`) } }
function takeRoom(db, number, pid) {
  const r = db.rooms.find(x => x.number === number); if (!r) throw new Fail(400, `Room ${number} does not exist. Add it under Room allocation first`)
  const n = db.patients.filter(p => p.room === number && p.admission_status === 'admitted' && p.id !== pid).length
  if (n >= r.capacity) throw new Fail(409, `Room ${number} is full (${n} of ${r.capacity} beds in use)`)
}
function setStaff(db, p, role, id) {
  db.assignments.filter(a => a.patient_id === p.id && a.role === role && !a.ended_at).forEach(a => { a.ended_at = now() })
  if (id) add('assignments', { patient_id: p.id, staff_id: id, role, assigned_at: now(), ended_at: null })
  p[`${role}_id`] = id ?? null
}
function announceStaff(db, p, roles) {
  for (const r of roles) if (p[`${r}_id`]) notify(db, [p[`${r}_id`]], { category: `${r}_assignment`, patientId: p.id, title: 'A patient was assigned to you', body: `${where(p)}.`, link: patientLink(p) })
  const ids = roles.map(r => p[`${r}_id`]).filter(Boolean); if (ids.length) handOver(db, p.id, ids)
  if (roles.length) notify(db, [p.user_id], { category: `${roles[0]}_assignment`, patientId: p.id, title: 'Your care team changed', body: `Doctor: ${nameOf(p.doctor_id) || 'not assigned'}. Nurse: ${nameOf(p.nurse_id) || 'not assigned'}.`, link: '/my/team' })
}
function admitIn(db, p, b, by) {
  if (p.admission_status === 'admitted') throw new Fail(409, 'This patient is already admitted')
  if (b.room) takeRoom(db, b.room, p.id)
  const last = db.admissions.filter(a => a.patient_id === p.id && a.discharged_on).map(a => a.discharged_on).sort().at(-1)
  if (last && b.admission_date < last) throw new Fail(400, `Admission cannot be before the last discharge (${last})`)
  add('admissions', { patient_id: p.id, room: b.room, reason: b.admission_reason, admitted_on: b.admission_date, discharged_on: null })
  Object.assign(p, { admission_status: 'admitted', admission_date: b.admission_date, admission_reason: b.admission_reason, room: b.room, discharge_date: null })
  for (const r of ['doctor', 'nurse']) setStaff(db, p, r, b[`${r}_id`])
  audit(by, p.id, 'Admitted patient', { room: b.room })
}
function announceAdmission(db, p) {
  desk(db, p, 'admission', 'Patient admitted', `${p.name}, ${p.code}, room ${p.room || 'not set'}.`)
  notify(db, [p.doctor_id, p.nurse_id], { category: 'admission', patientId: p.id, title: 'New patient admission', body: `${where(p)}.`, link: patientLink(p) })
  notify(db, [p.user_id], { category: 'admission', patientId: p.id, title: 'You have been admitted', body: `Room ${p.room || 'not set yet'}.`, link: '/my/admission' })
}
function createPatient(db, b, pw, mustChange, by) {
  if (db.patients.some(p => p.name.toLowerCase() === b.name.toLowerCase() && p.dob === b.dob && p.phone.replace(/\D/g, '') === b.phone.replace(/\D/g, ''))) throw new Fail(409, 'A patient with this name, date of birth and phone number is already registered')
  const code = nextCode(`MW-HSP-${new Date().getFullYear()}`), u = add('users', { code, role: 'patient', name: b.name, email: b.email, phone: b.phone, department: null, active: true, must_change: mustChange, version: 1, pw })
  const p = add('patients', { code, user_id: u.id, ...pick(b, ['name', 'dob', 'gender', 'email', 'phone', 'address', 'emergency_contact', 'blood_group']), room: null, doctor_id: null, nurse_id: null, admission_date: null, admission_reason: null, admission_status: 'pending', discharge_date: null, simulated: true })
  db.thresholds[p.id] = {}; db.readings[p.id] = []
  if (b.medical_history) add('records', { patient_id: p.id, kind: 'condition', title: 'History given at registration', details: b.medical_history, data: {}, author_id: by ?? u.id, created_at: now(), updated_at: null })
  audit(by ?? u.id, p.id, 'Registered patient')
  if (b.admission_date) admitIn(db, p, b, by); else for (const r of ['doctor', 'nurse']) if (b[`${r}_id`]) setStaff(db, p, r, b[`${r}_id`])
  desk(db, p, 'registration', by ? 'New patient registered' : 'New online registration', by ? undefined : `${p.name}, ${p.code}, is waiting for admission.`)
  if (b.admission_date) announceAdmission(db, p)
  announceStaff(db, p, ['doctor', 'nurse'].filter(r => p[`${r}_id`]))
  return p
}
function changeStay(db, p, b, by) {
  const from = p.room, room = 'room' in b && (b.room ?? null) !== p.room, staff = ['doctor', 'nurse'].filter(r => `${r}_id` in b && (b[`${r}_id`] ?? null) !== p[`${r}_id`])
  if (room) {
    if (b.room && p.admission_status !== 'admitted') throw new Fail(400, 'Admit the patient before giving a room')
    if (b.room) takeRoom(db, b.room, p.id)
    p.room = b.room; db.admissions.filter(a => a.patient_id === p.id && !a.discharged_on).forEach(a => { a.room = b.room }); audit(by, p.id, 'Changed room', { from, to: b.room })
  }
  for (const r of staff) { audit(by, p.id, `Changed assigned ${r}`, { from: p[`${r}_id`], to: b[`${r}_id`] }); setStaff(db, p, r, b[`${r}_id`]) }
  if (room) { const body = `${p.name}, ${p.code}: ${from || 'no room'} to ${p.room || 'no room'}.`; desk(db, p, 'room', 'Room changed', body); notify(db, [p.nurse_id, p.user_id], { category: 'room', patientId: p.id, title: 'Room changed', body }) }
  announceStaff(db, p, staff)
}

// ---- Views ----
const recordView = r => ({ ...r, author: nameOf(r.author_id) })
const reportView = (db, r) => ({ ...r, uploaded_name: nameOf(r.uploaded_by), patient_code: get('patients', r.patient_id).code, results: db.results.filter(x => x.report_id === r.id).map(x => ({ ...x, verified_name: nameOf(x.verified_by) })) })
const deviceView = (db, d, u) => { const p = d.patient_id && get('patients', d.patient_id); const { key, ...rest } = d; return { ...rest, patient_name: p?.name ?? null, patient_code: p?.code ?? null, room: p?.room ?? null, staff_name: nameOf(d.staff_id), errors: db.errors.filter(e => e.device_id === d.id && e.type !== 'reconnected' && Date.now() - new Date(e.at) < 864e5).length, latest: u.role !== 'admin' && p ? latestOf(db, p.id) : undefined } }
const seesDevice = (u, d) => { const p = d.patient_id && get('patients', d.patient_id); return u.role === 'admin' || d.staff_id === u.id || (p && sees(u, p)) || (u.role === 'doctor' && d.kind === 'monitor' && !d.patient_id) }
const myNotes = (db, u) => db.notifications.filter(n => n.user_id === u.id && (!['doctor', 'nurse'].includes(u.role) || !n.patient_id || get('patients', n.patient_id)?.[`${u.role}_id`] === u.id))
const myAlerts = (db, u) => db.alerts.filter(a => sees(u, get('patients', a.patient_id)))
const number = v => { const n = Number(String(v).replace(/,/g, '')); return String(v).trim() && Number.isFinite(n) ? n : null }
const lastDays = n => Array.from({ length: n }, (_, i) => localDay(Date.now() - (n - 1 - i) * 864e5))
const bins = (rows, ms) => { const m = new Map(); for (const r of rows) { const b = Math.floor(r[0] / ms) * ms; if (!m.has(b)) m.set(b, []); m.get(b).push(r) } return [...m] }
const mean = a => a.reduce((s, x) => s + x, 0) / a.length

const R = []
const on = (method, path, roles, fn) => R.push({ method, roles, fn, keys: [...path.matchAll(/:(\w+)/g)].map(m => m[1]), re: new RegExp(`^${path.replace(/:\w+/g, '([^/]+)')}$`) })
const STAFF = ['doctor', 'nurse', 'receptionist', 'admin'], ANY = [...STAFF, 'patient'], BEDSIDE = ['receptionist', ...CLINICAL]

// Patients
on('GET', '/patients', ANY, ({ db, u, query }) => { const s = (query.search || '').toLowerCase(); return db.patients.filter(p => sees(u, p) && [p.name, p.code, p.room].some(x => x?.toLowerCase().includes(s))).sort((a, b) => (a.admission_status === 'discharged') - (b.admission_status === 'discharged') || a.id - b.id).map(p => full(db, p, u)) })
on('POST', '/patients', ['receptionist'], ({ db, u, body, hash, temp }) => { const b = S.admit.parse(body); staffCheck(b); if (b.room && !b.admission_date) throw new Fail(400, 'Add an admission date to give a room'); return { ...pick(createPatient(db, b, hash, true, u.id), ['id', 'code']), temporary_password: temp } })
on('GET', '/patients/:id', ANY, ({ db, u, p }) => { viewed(db, u, p.id, 'Opened patient record'); return full(db, p, u) })
on('PATCH', '/patients/:id', ['receptionist', 'patient'], ({ db, u, p, body }) => {
  const contact = { phone: person.phone, address: person.address, emergency_contact: person.emergency_contact }, atDesk = u.role === 'receptionist'
  const b = z.object(atDesk ? { ...contact, room: opt(20), doctor_id: optId, nurse_id: optId } : contact).partial().parse(body), sent = Object.keys(b).filter(k => k in body), keys = sent.filter(k => k in contact)
  if (!sent.length) throw new Fail(400, 'Nothing to change')
  if (atDesk) { staffCheck(b); changeStay(db, p, Object.fromEntries(sent.filter(k => !(k in contact)).map(k => [k, b[k]])), u.id) }
  const before = pick(p, keys), after = pick(b, keys)
  if (JSON.stringify(before) !== JSON.stringify(after)) { Object.assign(p, after); audit(u.id, p.id, 'Updated patient details', { before, after }) }
  return { ok: true }
})
const setPassword = (user, hash, mustChange) => Object.assign(user, { pw: hash, must_change: mustChange, version: user.version + 1 })
on('POST', '/patients/:id/reset-password', ['receptionist'], ({ u, p, hash, temp }) => { setPassword(get('users', p.user_id), hash, true); emit([p.user_id], 'signed-out'); audit(u.id, p.id, 'Reset patient password'); return { code: p.code, temporary_password: temp } })

// Clinical records
on('GET', '/patients/:id/records', CLINICAL, ({ db, u, p }) => db.records.filter(r => r.patient_id === p.id && READ[u.role].includes(r.kind)).sort(byNew('created_at')).map(recordView))
on('GET', '/records', ['doctor', 'nurse'], ({ db, u, query }) => { const kinds = (query.kinds || '').split(',').filter(k => READ[u.role].includes(k)); if (!kinds.length) throw new Fail(403, 'Your role does not have access to this'); return db.records.filter(r => kinds.includes(r.kind) && sees(u, get('patients', r.patient_id))).sort(byNew('created_at')).map(r => ({ ...recordView(r), patient_name: get('patients', r.patient_id).name, patient_code: get('patients', r.patient_id).code })) })
const record = (u, body) => { const b = S.record.parse(body); if (!WRITE[u.role].includes(b.kind)) throw new Fail(403, 'Your role cannot add this kind of record'); const keep = b.kind === 'medication' ? ['dosage', 'frequency', 'start_date', 'end_date'] : ['date']; b.data = Object.fromEntries(Object.entries(b.data).filter(([k, v]) => keep.includes(k) && v)); return b }
const tellNurse = (db, u, p, b) => ['medication', 'allergy'].includes(b.kind) && notify(db, [p.nurse_id], { category: 'care_update', patientId: p.id, title: b.kind === 'allergy' ? 'Allergy record updated' : 'Medication record updated', body: `${p.name}, ${p.code}.`, link: `/patients/${p.id}/history` })
on('POST', '/patients/:id/records', ['doctor', 'nurse'], ({ db, u, p, body }) => { const b = record(u, body), r = add('records', { patient_id: p.id, ...b, author_id: u.id, created_at: now(), updated_at: null }); audit(u.id, p.id, `Added ${b.kind.replace('_', ' ')}`, { title: b.title }, [b.kind, r.id]); tellNurse(db, u, p, b); return { id: r.id } })
on('PUT', '/patients/:id/records/:rid', ['doctor', 'nurse'], ({ db, u, p, body, params }) => { const b = record(u, body), r = need(db.records.find(x => x.id === params.rid && x.patient_id === p.id && x.kind === b.kind)); audit(u.id, p.id, `Edited ${b.kind.replace('_', ' ')}`, { before: pick(r, ['title', 'details', 'data']), after: b }, [b.kind, r.id]); Object.assign(r, b, { updated_at: now() }); tellNurse(db, u, p, b); return { ok: true } })

// Monitoring
on('PUT', '/patients/:id/thresholds', ['doctor'], ({ db, u, p, body }) => { const b = z.partialRecord(z.enum(KEYS), S.band).parse(body); audit(u.id, p.id, 'Changed monitoring limits', { before: db.thresholds[p.id], after: b }); for (const [k, v] of Object.entries(b)) db.thresholds[p.id][k] = { param: k, ...v, updated_at: now() }; return db.thresholds[p.id] })
on('GET', '/patients/:id/history', CLINICAL, ({ db, p, query }) => {
  const [hours, ms] = { day: [24, 600e3], week: [168, 3600e3], month: [720, 4 * 3600e3] }[query.range] || [24, 600e3], t = db.thresholds[p.id], rank = { none: 0, unset: 0, normal: 1, warning: 2, critical: 3 }
  const rows = db.readings[p.id].filter(r => r[0] > Date.now() - hours * 3600e3)
  return { thresholds: t, simulated: rows.length > 0, points: bins(rows, ms).map(([b, l]) => ({ t: b, ...Object.fromEntries(KEYS.flatMap((k, j) => { const v = l.map(r => r[j + 1]).filter(x => x != null); if (!v.length) return []; const min = Math.min(...v), max = Math.max(...v), lo = statusOf(min, t[k]), hi = statusOf(max, t[k]); return [[k, { v: Math.round(mean(v) * 10) / 10, min, max, s: rank[lo] > rank[hi] ? lo : hi }]] })) })) }
})
on('GET', '/patients/:id/analysis', ['doctor'], ({ db, p, query }) => {
  const hours = [6, 12, 24, 72].includes(Number(query.hours)) ? Number(query.hours) : 6, cut = Date.now() - hours * 3600e3, list = bins(db.readings[p.id].filter(r => r[0] > cut - 864e5), 300e3)
  const items = KEYS.map((k, j) => { const pts = list.flatMap(([b, l]) => { const v = l.map(r => r[j + 1]).filter(x => x != null); return v.length ? [[b / 3600e3, mean(v)]] : [] }); return analyseSeries(k, pts.filter(x => x[0] * 3600e3 >= cut), pts.filter(x => x[0] * 3600e3 < cut).map(x => x[1]), db.thresholds[p.id][k]) }), f = items.filter(i => i.concern)
  return { hours, items, flagged: f.length, simulated: list.length > 0, generatedAt: now(), overall: !items.some(i => i.enough) ? 'Not enough readings in this period to analyse.' : f.length > 1 ? `${f.length} parameters changed in the same period: ${f.map(x => x.label).join(', ')}. Changes together deserve an early clinical review.` : f.length ? `${f[0].label} shows a change worth reviewing.` : 'No concerning trend found in this period.' }
})
on('POST', '/patients/:id/simulate', ['doctor'], ({ db, u, p, body }) => {
  const b = z.object({ param: z.enum(KEYS), mode: z.enum(MODES) }).parse(body), t = db.thresholds[p.id][b.param], d = db.devices.find(x => x.patient_id === p.id && x.simulated)
  if (!d) throw new Fail(400, 'This patient is not on a simulated monitor')
  if (['warning', 'critical'].includes(b.mode) && !t) throw new Fail(400, 'Set monitoring limits for this parameter first')
  audit(u.id, p.id, 'Started a sensor test', b); return { seconds: simulate(db, d, b.mode, b.param, t) }
})

// Emergencies
on('GET', '/alerts', CLINICAL, ({ db, u, query }) => myAlerts(db, u).filter(a => (!query.patient || a.patient_id === Number(query.patient)) && (!query.open || !a.resolved_at)).sort(byNew('detected_at')).map(a => alertView(db, a)))
on('GET', '/alert-stats', CLINICAL, ({ db, u }) => lastDays(7).map(d => { const l = myAlerts(db, u).filter(a => localDay(+new Date(a.detected_at)) === d); return { day: d, critical: l.filter(a => a.severity === 'critical').length, warning: l.filter(a => a.severity === 'warning').length } }).filter(x => x.critical + x.warning))
const alert = (db, u, id) => need(myAlerts(db, u).find(a => a.id === id), 'Event not found'), others = (a, u) => { const p = get('patients', a.patient_id); return [p.doctor_id, p.nurse_id].filter(id => id !== u.id) }
on('GET', '/alerts/:aid', CLINICAL, ({ db, u, params }) => {
  const a = alert(db, u, params.aid), staff = u.role !== 'patient', of = t => db[t].filter(x => x.alert_id === a.id), j = KEYS.indexOf(a.param) + 1, from = +new Date(a.detected_at)
  return { ...alertView(db, a), deliveries: staff ? of('deliveries').map(x => ({ ...x, name: nameOf(x.user_id) })) : [], notes: staff ? of('alertNotes').map(x => ({ ...x, name: nameOf(x.author_id) })) : [],
    history: of('alertHistory').filter(h => staff || ['created', 'acknowledged', 'resolved'].includes(h.event)).map(h => staff ? { ...h, name: nameOf(h.user_id) } : pick(h, ['id', 'event', 'at'])),
    followup: bins(db.readings[a.patient_id].filter(r => r[0] >= from && r[0] < from + 3600e3 && r[j] != null), 10e3).map(([t, l]) => ({ t, v: Math.round(mean(l.map(r => r[j])) * 10) / 10 })) }
})
on('POST', '/alerts/:aid/ack', ['doctor', 'nurse'], ({ db, u, params }) => {
  const a = alert(db, u, params.aid); if (a.ack_at || a.resolved_at) throw new Fail(409, 'This alert was already acknowledged or resolved')
  Object.assign(a, { status: 'acknowledged', ack_by: u.id, ack_at: now(), ack_via: 'dashboard' }); log(a.id, 'acknowledged', u.id, 'dashboard'); const v = alertView(db, a)
  notify(db, others(a, u), { category: 'emergency_update', patientId: a.patient_id, title: `Alert acknowledged by ${u.name}`, body: `${v.label}, ${v.patient_name}, ${v.patient_code}.`, link: `/alerts/${a.id}` }); audit(u.id, a.patient_id, 'Acknowledged alert', { event: a.code }, ['event', a.id]); changed(db, a); return { ok: true }
})
on('POST', '/alerts/:aid/notes', ['doctor', 'nurse'], ({ db, u, params, body }) => {
  const a = alert(db, u, params.aid), b = z.object({ kind: z.enum(u.role === 'doctor' ? ['observation', 'treatment', 'recovery'] : ['nursing']), body: text(4000) }).parse(body)
  add('alertNotes', { alert_id: a.id, author_id: u.id, ...b, created_at: now() }); log(a.id, 'note added', u.id, b.kind); audit(u.id, a.patient_id, `Added ${b.kind} note to event`, { event: a.code })
  notify(db, others(a, u), { category: 'emergency_update', patientId: a.patient_id, title: 'New note on an emergency event', body: `${a.code}, ${get('patients', a.patient_id).name}, from ${u.name}.`, link: `/alerts/${a.id}` }); changed(db, a); return { ok: true }
})
on('POST', '/alerts/:aid/resolve', ['doctor'], ({ db, u, params, body }) => {
  const a = alert(db, u, params.aid), b = z.object({ body: text(4000) }).parse(body), v = alertView(db, a); if (a.resolved_at) throw new Fail(409, 'This event is already resolved')
  Object.assign(a, { status: 'resolved', resolved_by: u.id, resolved_at: now(), ack_by: a.ack_by ?? u.id, ack_at: a.ack_at ?? now(), ack_via: a.ack_via ?? 'dashboard' }); add('alertNotes', { alert_id: a.id, author_id: u.id, kind: 'recovery', body: b.body, created_at: now() }); log(a.id, 'resolved', u.id); audit(u.id, a.patient_id, 'Resolved event', { event: a.code }, ['event', a.id])
  const n = { category: 'emergency_update', patientId: a.patient_id, link: `/alerts/${a.id}` }; notify(db, others(a, u), { ...n, title: 'Emergency event resolved', body: `${v.label}, ${v.patient_name}, ${v.patient_code}.` }); notify(db, [v.patient_user], { ...n, title: `${v.label} alert was closed by your doctor`, body: 'Ask your care team if you have questions.' }); changed(db, a); return { ok: true }
})

// Reports
on('GET', '/patients/:id/reports', ['doctor', 'patient'], ({ db, p }) => db.reports.filter(r => r.patient_id === p.id).sort(byNew('test_date')).map(r => reportView(db, r)))
on('GET', '/reports', ['doctor'], ({ db, u }) => db.reports.filter(r => sees(u, get('patients', r.patient_id))).sort(byNew('uploaded_at')).map(r => { const p = get('patients', r.patient_id), l = db.results.filter(x => x.report_id === r.id); return { ...r, patient_name: p.name, patient_code: p.code, results: l.length, unverified: l.filter(x => !x.verified_at).length } }))
on('POST', '/patients/:id/reports', ['doctor', 'patient'], ({ db, u, p, body }) => {
  const b = S.report.parse(body), r = add('reports', { patient_id: p.id, ...b, filename: body.filename, mime: body.mime, uploaded_by: u.id, uploaded_at: now(), extraction: 'processing', method: null, remarks: null })
  audit(u.id, p.id, 'Uploaded report', { filename: r.filename }, ['report', r.id]); const n = { category: 'report_new', patientId: p.id }
  if (u.role === 'patient') notify(db, [p.doctor_id], { ...n, title: 'New medical report uploaded', body: `${where(p)}: ${r.filename}`, link: `/patients/${p.id}/reports` }); else notify(db, [p.user_id], { ...n, title: 'A new report is available', body: r.filename, link: '/my/reports' })
  return { id: r.id }
})
export function reportRead(db, id, x) { // x is null when the file could not be read
  const r = get('reports', id); if (!r) return
  const p = get('patients', r.patient_id), n = { category: 'report_verify', patientId: p.id, link: `/patients/${p.id}/reports` }
  if (!x) r.extraction = 'failed'
  else {
    x.results.forEach(y => add('results', { report_id: id, ...pick(y, ['name', 'value', 'value_num', 'unit', 'ref_low', 'ref_high', 'confidence']), verified_by: null, verified_at: null }))
    Object.assign(r, { extraction: x.results.length ? 'done' : 'none', method: x.method, remarks: x.remarks }); const low = x.results.filter(y => y.confidence < 0.8).length
    notify(db, [p.doctor_id], x.results.length ? { ...n, severity: low ? 'warning' : 'info', title: `${x.results.length} report result${x.results.length > 1 ? 's' : ''} to verify`, body: `${where(p)}.${low ? ` ${low} read with low confidence.` : ''}` } : { ...n, severity: 'warning', title: 'Report needs manual entry', body: `${where(p)}. No result table was found in the file.` })
  }
  emit([p.doctor_id, p.user_id], 'reports-changed', { patientId: p.id })
}
export const report = (db, u, id) => need(db.reports.find(r => r.id === id && sees(u, get('patients', r.patient_id)) && ['doctor', 'patient'].includes(u.role)), 'Report not found')
export const openedReport = (db, u, r) => viewed(db, u, r.patient_id, 'Opened medical report', ['report', r.id])
on('POST', '/reports/:rid/results', ['doctor'], ({ db, u, params, body }) => { const r = report(db, u, params.rid), b = S.result.parse(body); add('results', { report_id: r.id, ...pick(b, ['name', 'value', 'unit', 'ref_low', 'ref_high']), value_num: number(b.value), confidence: 1, verified_by: u.id, verified_at: now() }); audit(u.id, r.patient_id, 'Entered report result', b); emit([r.uploaded_by], 'reports-changed'); return { ok: true } })
on('PUT', '/reports/:rid/results/:xid', ['doctor'], ({ db, u, params, body }) => { const r = report(db, u, params.rid), b = S.result.parse(body), x = need(db.results.find(y => y.id === params.xid && y.report_id === r.id)); audit(u.id, r.patient_id, 'Verified report result', { before: pick(x, ['name', 'value', 'unit', 'ref_low', 'ref_high']), after: b }); Object.assign(x, pick(b, ['name', 'value', 'unit', 'ref_low', 'ref_high']), { value_num: number(b.value), verified_by: u.id, verified_at: now() }); return { ok: true } })
on('DELETE', '/reports/:rid/results/:xid', ['doctor'], ({ db, u, params }) => { const r = report(db, u, params.rid), x = need(db.results.find(y => y.id === params.xid && y.report_id === r.id)); db.results = db.results.filter(y => y !== x); audit(u.id, r.patient_id, 'Removed wrongly read result', pick(x, ['name', 'value', 'unit'])); return { ok: true } })

// Reception
on('POST', '/patients/:id/admit', ['receptionist'], ({ db, u, p, body }) => { const b = S.stay.parse(body); staffCheck(b); admitIn(db, p, b, u.id); announceAdmission(db, p); announceStaff(db, p, ['doctor', 'nurse'].filter(r => p[`${r}_id`])); return { ok: true } })
on('POST', '/patients/:id/discharge', ['receptionist'], ({ db, u, p, body }) => {
  const { discharge_date: date } = z.object({ discharge_date: day }).parse(body)
  if (p.admission_status !== 'admitted') throw new Fail(409, 'This patient is not admitted'); if (date < p.admission_date) throw new Fail(400, 'Discharge cannot be before admission'); if (date > localDay()) throw new Fail(400, 'Discharge cannot be in the future')
  db.admissions.filter(a => a.patient_id === p.id && !a.discharged_on).forEach(a => Object.assign(a, { discharged_on: date, room: p.room })); Object.assign(p, { admission_status: 'discharged', discharge_date: date, room: null })
  db.mappings.filter(m => m.patient_id === p.id && !m.ended_at).forEach(m => { m.ended_at = now() }); db.devices.filter(d => d.patient_id === p.id).forEach(d => Object.assign(d, { patient_id: null, sensors: {} })); audit(u.id, p.id, 'Discharged patient')
  desk(db, p, 'discharge', 'Patient discharged'); notify(db, [p.doctor_id, p.nurse_id], { category: 'discharge', patientId: p.id, title: 'Patient discharged', body: `${p.name}, ${p.code}.`, link: patientLink(p) }); notify(db, [p.user_id], { category: 'discharge', patientId: p.id, title: 'You have been discharged', body: 'Your records stay available here.', link: '/my/admission' }); return { ok: true }
})
on('GET', '/patients/:id/admissions', BEDSIDE, ({ db, u, p }) => db.admissions.filter(a => a.patient_id === p.id).sort(byNew('admitted_on')).map(a => pick(a, ['id', 'room', 'admitted_on', 'discharged_on', ...(u.role === 'receptionist' ? [] : ['reason'])])))
on('GET', '/patients/:id/team', BEDSIDE, ({ db, p }) => db.assignments.filter(a => a.patient_id === p.id).sort((a, b) => !b.ended_at - !a.ended_at || recent(a.assigned_at, b.assigned_at)).map(a => ({ ...a, name: nameOf(a.staff_id), department: get('users', a.staff_id).department })))
on('GET', '/staff', ['receptionist', 'admin'], ({ db }) => db.users.filter(x => ['doctor', 'nurse'].includes(x.role) && x.active).map(x => pick(x, ['id', 'name', 'role', 'department'])))
on('GET', '/rooms', ['receptionist'], ({ db }) => [...db.rooms].sort((a, b) => a.number.localeCompare(b.number)).map(r => ({ ...r, patients: db.patients.filter(p => p.room === r.number && p.admission_status === 'admitted').map(p => pick(p, ['id', 'name', 'code'])) })))
on('POST', '/rooms', ['receptionist'], ({ db, u, body }) => { const b = S.room.parse(body); if (db.rooms.some(r => r.number === b.number)) throw new Fail(409, 'A room with that number already exists'); const r = add('rooms', b); audit(u.id, null, 'Added room', b, ['room', r.id]); return r })
on('PATCH', '/rooms/:rid', ['receptionist'], ({ db, u, params, body }) => { const b = S.room.omit({ number: true }).parse(body), r = need(get('rooms', params.rid)), n = db.patients.filter(p => p.room === r.number && p.admission_status === 'admitted').length; if (b.capacity < n) throw new Fail(409, `${n} patients are in this room now`); Object.assign(r, b); audit(u.id, null, 'Changed room details', b, ['room', r.id]); return { ok: true } })
on('GET', '/desk-stats', ['receptionist'], ({ db }) => lastDays(7).map(d => ({ day: d, admitted: db.admissions.filter(a => a.admitted_on === d).length, discharged: db.admissions.filter(a => a.discharged_on === d).length })))
const apptView = x => { const p = get('patients', x.patient_id); return { ...x, patient_name: p.name, patient_code: p.code, doctor_name: nameOf(x.doctor_id) } }
on('GET', '/appointments', ['receptionist', 'doctor', 'patient'], ({ db, u }) => db.appointments.filter(x => u.role === 'receptionist' || x.doctor_id === u.id || get('patients', x.patient_id).user_id === u.id).sort(byNew('at')).map(apptView))
const tellAppt = (db, x, title) => { const a = apptView(x), when = new Date(a.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }), n = { category: 'appointment', title, link: '/appointments' }; notifyDesk(db, { ...n, patientId: a.patient_id, body: `${a.patient_name}, ${a.patient_code}, with ${a.doctor_name}, ${when}.` }); notify(db, [a.doctor_id], { ...n, body: `${a.patient_name}, ${a.patient_code}, ${when}.` }); notify(db, [get('patients', a.patient_id).user_id], { ...n, patientId: a.patient_id, body: `With ${a.doctor_name}, ${when}.` }) }
on('POST', '/appointments', ['receptionist'], ({ db, u, body }) => {
  const b = z.object({ patient_id: z.number().int(), doctor_id: z.number().int(), at: z.iso.datetime() }).parse(body); staffCheck(b); need(get('patients', b.patient_id), 'Patient not found')
  if (new Date(b.at) < new Date()) throw new Fail(400, 'Choose a time in the future'); if (db.appointments.some(x => x.doctor_id === b.doctor_id && x.at === b.at && x.status === 'booked')) throw new Fail(409, 'The doctor already has an appointment at that time')
  const a = add('appointments', { ...b, status: 'booked', created_by: u.id }); audit(u.id, b.patient_id, 'Booked appointment', { at: b.at }, ['appointment', a.id]); tellAppt(db, a, 'Appointment booked'); return { id: a.id }
})
on('PATCH', '/appointments/:xid', ['receptionist'], ({ db, u, params, body }) => { const status = z.enum(['completed', 'cancelled']).parse(body.status), a = need(db.appointments.find(x => x.id === params.xid && x.status === 'booked'), 'This appointment is not open'); a.status = status; audit(u.id, a.patient_id, `Marked appointment ${status}`, {}, ['appointment', a.id]); tellAppt(db, a, `Appointment ${status}`); return { ok: true } })

// Notifications
on('GET', '/notifications', ANY, ({ db, u, query: f }) => { const all = myNotes(db, u), l = all.filter(n => (!f.before || n.id < Number(f.before)) && (!f.category || n.category === f.category) && (!f.severity || n.severity === f.severity) && (!f.unread || !n.read_at)).sort((a, b) => b.id - a.id); return { items: l.slice(0, 50), more: l.length > 50, categories: [...new Set(all.map(n => n.category))].map(c => [c, CATEGORIES[c]]).sort((a, b) => a[1].localeCompare(b[1])) } })
on('GET', '/notifications/count', ANY, ({ db, u }) => ({ unread: myNotes(db, u).filter(n => !n.read_at).length }))
on('POST', '/notifications/read', ANY, ({ db, u, body }) => { const id = Number(body?.id) || null; db.notifications.filter(n => n.user_id === u.id && (!id || n.id === id)).forEach(n => { n.read_at = id && body.unread ? null : n.read_at || now() }); return { ok: true } })

// Devices
on('GET', '/devices', ['admin', 'doctor', 'nurse'], ({ db, u }) => db.devices.filter(d => seesDevice(u, d)).map(d => deviceView(db, d, u)))
const device = (u, id) => { const d = get('devices', id); return need(d && seesDevice(u, d) && d, 'Device not found') }
on('GET', '/devices/:did/log', ['admin', 'doctor', 'nurse'], ({ db, u, params }) => { const d = device(u, params.did); return { errors: db.errors.filter(e => e.device_id === d.id).sort((a, b) => b.id - a.id).slice(0, 100), mappings: u.role === 'nurse' ? [] : db.mappings.filter(m => m.device_id === d.id && (u.role === 'admin' || get('patients', m.patient_id)?.doctor_id === u.id)).sort((a, b) => b.id - a.id).map(m => ({ ...m, patient_code: get('patients', m.patient_id)?.code ?? null, staff_name: nameOf(m.staff_id), mapped_by: nameOf(m.mapped_by) })) } })
on('POST', '/devices', ['admin'], ({ u, body }) => { const b = z.object({ kind: z.enum(['monitor', 'pager']), simulated: z.boolean().default(false) }).parse(body), key = newKey(), d = add('devices', { code: nextCode(b.kind === 'monitor' ? 'MON' : 'PGR'), kind: b.kind, simulated: b.kind === 'monitor' && b.simulated, online: false, last_seen: null, last_data_at: null, sensors: {}, patient_id: null, staff_id: null, created_at: now() }); audit(u.id, null, 'Registered device', { code: d.code }, ['device', d.id]); return { code: d.code, key } })
on('POST', '/devices/:did/key', ['admin'], ({ u, params }) => { const d = device(u, params.did); audit(u.id, null, 'Replaced device key', { code: d.code }, ['device', d.id]); return { code: d.code, key: newKey() } })
on('PATCH', '/devices/:did', ['admin', 'doctor'], ({ db, u, params, body }) => {
  const d = device(u, params.did), col = d.kind === 'monitor' ? 'patient_id' : 'staff_id', target = body[col] ?? null
  if (u.role === 'doctor' && col === 'staff_id') throw new Fail(403, 'The administrator maps pocket devices')
  if (target && col === 'patient_id') { const p = get('patients', target); if (!p || !sees(u, p)) throw new Fail(403, 'You can only map monitors to your own patients'); if (p.admission_status !== 'admitted') throw new Fail(400, 'Only an admitted patient can have a monitor') }
  if (target && col === 'staff_id' && !(['doctor', 'nurse'].includes(get('users', target)?.role) && get('users', target).active)) throw new Fail(400, 'Choose an active doctor or nurse')
  if (target === d[col]) return { ok: true }
  const old = d.patient_id
  db.mappings.filter(m => !m.ended_at && (m.device_id === d.id || (target && m[col] === target))).forEach(m => { m.ended_at = now() })
  if (target) db.devices.filter(x => x[col] === target).forEach(x => Object.assign(x, { [col]: null, sensors: {} }))
  Object.assign(d, { [col]: target, sensors: {} }); if (target) add('mappings', { device_id: d.id, patient_id: null, staff_id: null, [col]: target, mapped_at: now(), ended_at: null, mapped_by: u.id })
  audit(u.id, col === 'patient_id' ? target ?? old : null, target ? 'Mapped device' : 'Unmapped device', { code: d.code }, ['device', d.id]); return { ok: true }
})

// Administrator
on('GET', '/users', ['admin'], ({ db }) => db.users.filter(x => x.role !== 'patient').map(x => ({ ...me(x), active: x.active })))
on('POST', '/users', ['admin'], ({ u, body, hash, temp }) => { const b = z.object({ role: z.enum(['doctor', 'nurse', 'receptionist']), name: text(100), email: person.email, phone: opt(20), department: opt(80) }).parse(body), x = add('users', { code: nextCode({ doctor: 'DOC', nurse: 'NUR', receptionist: 'REC' }[b.role]), ...b, active: true, must_change: true, version: 1, pw: hash }); audit(u.id, null, 'Created staff account', { code: x.code }, ['user', x.id]); return { code: x.code, temporary_password: temp } })
const staffUser = id => { const x = get('users', id); return need(x && x.role !== 'patient' && x) }
on('PATCH', '/users/:uid', ['admin'], ({ u, params, body }) => { const active = z.boolean().parse(body.active), x = staffUser(params.uid); if (x.id === u.id) throw new Fail(400, 'You cannot disable your own account'); Object.assign(x, { active, version: x.version + 1 }); emit([x.id], 'signed-out'); audit(u.id, null, active ? 'Enabled staff account' : 'Disabled staff account', { code: x.code }, ['user', x.id]); return { ok: true } })
on('POST', '/users/:uid/reset-password', ['admin'], ({ u, params, hash, temp }) => { const x = staffUser(params.uid); if (x.id === u.id) throw new Fail(400, 'Change your own password on My profile'); setPassword(x, hash, true); emit([x.id], 'signed-out'); audit(u.id, null, 'Reset staff password', { code: x.code }, ['user', x.id]); return { code: x.code, temporary_password: temp } })
on('GET', '/patients/:id/audit', ['doctor'], ({ db, p }) => db.audit.filter(a => a.patient_id === p.id).sort(byNew('at')).slice(0, 200).map(a => ({ ...a, name: nameOf(a.user_id) })))
on('GET', '/audit', ['admin'], ({ db, query }) => { const s = (query.search || '').toLowerCase(); return db.audit.map(({ detail, ...a }) => ({ ...a, user_code: get('users', a.user_id)?.code ?? null, name: nameOf(a.user_id), patient_code: get('patients', a.patient_id)?.code ?? null })).filter(a => [a.action, a.user_code, a.name, a.patient_code].some(x => x?.toLowerCase().includes(s))).sort(byNew('at')).slice(0, 300) })
on('GET', '/system', ['admin'], ({ db }) => ({ items: [
  ['Demonstration data', 'demo', `Kept in this browser only: ${Object.values(db.readings).reduce((n, r) => n + r.length, 0)} simulated readings`], ['Report files', 'demo', 'Sample reports are drawn on request. Uploaded files stay in this browser'], ['Simulator', 'demo', 'Running for monitors marked as simulated'],
  ['Server and database', 'off', 'Not part of the frontend-only version'], ['HTTP device connection', 'off', 'Not part of the frontend-only version'], ['MQTT broker', 'off', 'Not part of the frontend-only version'], ['Email', 'off', 'Not part of the frontend-only version'],
  ['Real sensor hardware', 'off', 'No real device can connect to this version'], ['External AI service', 'off', 'No AI model is connected. Trends are calculated from the simulated readings with statistics']
].map(([name, state, detail]) => ({ name, state, detail })) }))
on('POST', '/system/backup', ['admin'], ({ u }) => { const name = `mediwatch-demo-${localDay()}.json`; audit(u.id, null, 'Created backup', { name }); return { name } })

// Sign-in pages. The password itself is turned into a hash before it gets here.
export const open = {
  login: (db, { code, hash }) => { const u = db.users.find(x => x.code === String(code || '').trim().toUpperCase()); if (!u?.active || u.pw !== hash) { if (u) audit(u.id, null, 'Failed sign-in'); throw new Fail(401, 'The ID or password is not correct', true) } audit(u.id, null, 'Signed in'); return u },
  register: (db, body, hash) => ({ code: createPatient(db, S.register.parse(body), hash, false).code }),
  forgot: (db, code) => { const u = db.users.find(x => x.active && x.code === text(40).parse(code).toUpperCase()); if (!u) return { ok: true }; const reset = String(crypto.getRandomValues(new Uint32Array(1))[0] % 9e7 + 1e7); db.resets[u.id] = { reset, until: Date.now() + 900e3, tries: 0 }; return { ok: true, demo_code: reset } },
  reset: (db, b, hash) => { password.parse(b.password); const u = db.users.find(x => x.code === String(b.code).toUpperCase()), r = u && db.resets[u.id]; if (!r || r.until < Date.now() || r.tries++ > 4 || r.reset !== String(b.reset).trim()) throw new Fail(400, 'That code is wrong or has expired', true); delete db.resets[u.id]; setPassword(u, hash, false); emit([u.id], 'signed-out'); audit(u.id, null, 'Reset password'); return { ok: true } },
  change: (db, u, current, next, plain) => { password.parse(plain); if (u.pw !== current) throw new Fail(400, 'Your current password is not correct', true); setPassword(u, next, false); audit(u.id, null, 'Changed password'); return u }
}

export function run(db, u, method, path, query, body, extra) {
  for (const r of R) {
    const m = r.method === method && r.re.exec(path); if (!m) continue
    if (r.roles !== ANY && !r.roles.includes(u.role)) throw new Fail(403, 'Your role does not have access to this')
    const params = Object.fromEntries(r.keys.map((k, i) => [k, Number(m[i + 1])])), p = 'id' in params ? get('patients', params.id) : null
    if ('id' in params && !(p && sees(u, p))) throw new Fail(404, 'Patient not found')
    return r.fn({ db, u, p, params, query, body: body || {}, ...extra })
  }
  throw new Fail(404, 'Not found')
}
export { tempPassword }
export const PARAM_LIST = PARAMS
