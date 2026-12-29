// Demonstration data. Every person, reading, report and event here is invented and labelled as simulated in the website.
import { KEYS, PARAMS } from './params.js'
import { clean } from './values.js'

const H = 3600e3, D = 24 * H
export const DEMO_PASSWORD = 'Demo@2026'
export const localDay = (t = Date.now()) => { const d = new Date(t); return new Date(t - d.getTimezoneOffset() * 60e3).toISOString().slice(0, 10) }
export const TABLES = ['users', 'patients', 'admissions', 'assignments', 'rooms', 'records', 'devices', 'mappings', 'errors', 'alerts', 'deliveries', 'alertNotes', 'alertHistory', 'reports', 'results', 'appointments', 'notifications', 'audit']

const width = { heart_rate: [22, 24, 34, 40], systolic: [22, 22, 36, 42], diastolic: [18, 16, 26, 28], resp_rate: [5, 5, 8, 9], spo2: [3, 4, 6, 4], temperature: [0.9, 0.8, 1.6, 1.7] }
const STEP = [2.5, 3, 2, 0.6, 0.4, 0.07], r1 = v => Math.round(v * 10) / 10

// One simulated reading every 20 minutes for the last week, hourly before that.
export function pastReadings(from, to, base, start = base, ramp) {
  const v = [...start], out = []
  for (let t = from; t < to; t += t < to - 7 * D ? H : 20 * 60e3) {
    const wave = Math.sin((new Date(t).getHours() - 9) / 24 * 2 * Math.PI)
    out.push([t, ...KEYS.map((k, j) => { v[j] += (base[j] - v[j]) * 0.25 + (Math.random() - 0.5) * 2 * STEP[j]; return clean(k, v[j] + wave * STEP[j] * 0.8 + (ramp ? ramp(t, j) : 0)) })])
  }
  return out
}

export function seed(db) {
  const NOW = Date.now(), at = h => new Date(NOW - h * H).toISOString(), day = n => localDay(NOW - n * D), year = new Date().getFullYear()
  for (const t of TABLES) db[t] = []
  Object.assign(db, { thresholds: {}, readings: {}, sim: {}, lastStatus: {}, presence: {}, resets: {}, lastTick: 0 })
  const put = (t, row) => { db.seq[t] = (db.seq[t] || 0) + 1; const r = { id: db.seq[t], ...row }; db[t].push(r); return r }
  const code = (p, pad = 3) => { const k = `code:${p}`; db.seq[k] = (db.seq[k] || 0) + 1; return `${p}-${String(db.seq[k]).padStart(pad, '0')}` }
  const user = (prefix, role, name, department, more) => put('users', { code: code(prefix), role, name, department, email: null, phone: null, active: true, must_change: false, version: 1, pw: null, ...more })

  const admin = user('ADM', 'admin', 'Hospital Administrator', null)
  const S = {}
  for (const [p, role, name, dept] of [['DOC', 'doctor', 'Dr. Demo Anand', 'General Medicine'], ['DOC', 'doctor', 'Dr. Demo Fathima', 'Cardiology'], ['NUR', 'nurse', 'Nurse Demo Latha', 'Ward A'], ['NUR', 'nurse', 'Nurse Demo Joseph', 'Ward B'], ['REC', 'receptionist', 'Demo Reception', 'Front desk']]) { const u = user(p, role, name, dept); S[u.code] = u.id }
  const DOC = S['DOC-001'], DOC2 = S['DOC-002'], N1 = S['NUR-001'], N2 = S['NUR-002'], REC = S['REC-001']
  for (const [number, ward, capacity] of [['A-101', 'Ward A', 1], ['A-102', 'Ward A', 2], ['A-103', 'Ward A', 2], ['B-204', 'Ward B', 1], ['B-206', 'Ward B', 2], ['B-207', 'Ward B', 4]]) put('rooms', { number, ward, capacity })

  const people = [
    { name: 'Demo Patient Arun', dob: '1968-04-12', g: 'Male', bg: 'B+', room: 'A-101', d: DOC, n: N1, days: 12, why: 'Observation after chest infection', base: [84, 128, 80, 17, 96, 37], drift: true, old: [140, 135, 'A-103', 'Chest infection'],
      rec: [['condition', 'Type 2 diabetes', 'Known for 9 years'], ['condition', 'High blood pressure', 'Known for 6 years'], ['allergy', 'Penicillin', 'Skin rash'], ['surgery', 'Appendix removal', 'No complications', { date: '1995-06-10' }], ['treatment', 'Oxygen support', 'Given by mask on the first two days, then stopped'],
        ['medication', 'Metformin', 'With food', { dosage: '500 mg', frequency: 'Twice daily', start_date: day(900) }], ['medication', 'Amlodipine', null, { dosage: '5 mg', frequency: 'Once daily', start_date: day(700) }], ['clinical_note', 'Ward round', 'Breathing easier than yesterday. Continue monitoring.'], ['observation', 'Chest examination', 'Mild crackles on the right side, improving'],
        ['lifestyle', 'Activity', 'Walks 20 minutes a day; stopped smoking in 2015'], ['diet', 'Diabetic diet', 'Low sugar, reduced salt'], ['nursing_observation', 'Morning check', 'Comfortable, eating well, no breathlessness at rest'], ['care_record', 'Position changed', 'Sitting upright, breathing exercises done']] },
    { name: 'Demo Patient Meena', dob: '1985-11-02', g: 'Female', bg: 'O+', room: 'A-102', d: DOC, n: N1, days: 6, why: 'Recovery after surgery', base: [76, 116, 74, 15, 98, 36.8],
      rec: [['surgery', 'Gallbladder removal', 'Keyhole surgery', { date: day(5) }], ['allergy', 'None known', null], ['medication', 'Paracetamol', 'For pain when needed', { dosage: '650 mg', frequency: 'Up to three times daily', start_date: day(5) }], ['clinical_note', 'After surgery', 'Wound clean and dry. Walking with help.'], ['diet', 'Soft diet', 'Light meals during recovery'], ['lifestyle', 'Work', 'Desk job, plans four weeks of rest'], ['nursing_observation', 'Wound check', 'No redness or swelling'], ['care_record', 'Dressing changed', 'Sterile dressing applied']] },
    { name: 'Demo Patient Rahim', dob: '1957-01-25', g: 'Male', bg: 'A+', room: 'B-204', d: DOC2, n: N2, days: 9, why: 'Heart rhythm monitoring', base: [68, 134, 82, 16, 95, 36.6],
      rec: [['condition', 'Heart rhythm disorder', 'Under cardiology review'], ['allergy', 'None known', null], ['medication', 'Metoprolol', null, { dosage: '25 mg', frequency: 'Twice daily', start_date: day(60) }], ['clinical_note', 'Cardiology review', 'Rhythm steady on the monitor today'], ['lifestyle', 'Caffeine', 'Two cups of coffee a day, advised to reduce'], ['diet', 'Low salt diet', 'Less than 5 g of salt a day'], ['nursing_observation', 'Evening check', 'No chest pain, slept well'], ['care_record', 'Sensor pads replaced', 'Skin intact']] },
    { name: 'Demo Patient Kavya', dob: '1999-08-17', g: 'Female', bg: 'AB+', room: 'B-206', d: DOC, n: N2, days: 3, why: 'Fever under evaluation', base: [92, 112, 70, 18, 97, 37.6],
      rec: [['condition', 'Fever', 'Started four days before admission'], ['allergy', 'Sulfa medicines', 'Rash in childhood'], ['clinical_note', 'Fever review', 'Blood tests sent. Fluids encouraged.'], ['diet', 'Fluids', 'At least 2.5 litres a day'], ['nursing_observation', 'Night check', 'Slept in short periods, drinking enough'], ['care_record', 'Cooling measures', 'Room cooled, light clothing']] },
    { name: 'Demo Patient Lakshmi', dob: '1974-03-09', g: 'Female', bg: 'O-', room: 'B-207', d: DOC2, n: N1, days: 1, why: 'Blood pressure review', base: [80, 142, 88, 16, 97, 36.7],
      rec: [['condition', 'High blood pressure', 'Known for 3 years'], ['medication', 'Telmisartan', null, { dosage: '40 mg', frequency: 'Once daily', start_date: day(200) }], ['nursing_observation', 'Admission check', 'Settled in the ward']] },
    { name: 'Demo Patient Selvam', dob: '1962-12-14', g: 'Male', bg: 'B-', d: DOC, n: N1, days: 10, out: 2, why: 'Stomach infection', base: [78, 122, 78, 16, 97, 36.8], rec: [['condition', 'Stomach infection', 'Recovered'], ['treatment', 'Fluids by drip', 'Given for two days'], ['clinical_note', 'Before discharge', 'Eating normally. Home with advice.']] },
    { name: 'Demo Patient Imran', dob: '1991-07-21', g: 'Male', bg: 'A-', pending: true, rec: [] }
  ]
  const P = []
  for (const x of people) {
    const c = code(`MW-HSP-${year}`), u = put('users', { code: c, role: 'patient', name: x.name, department: null, email: null, phone: null, active: true, must_change: false, version: 1, pw: null })
    const inside = !x.pending && !x.out, adm = x.days && new Date(NOW - x.days * D)
    const p = put('patients', { code: c, user_id: u.id, name: x.name, dob: x.dob, gender: x.g, email: null, phone: '+91 00000 00000', address: 'Demonstration address', emergency_contact: 'Demo relative, +91 00000 00000', blood_group: x.bg, room: inside ? x.room : null,
      doctor_id: x.d ?? null, nurse_id: x.n ?? null, admission_date: x.pending ? null : day(x.days), admission_reason: x.why ?? null, admission_status: x.pending ? 'pending' : x.out ? 'discharged' : 'admitted', discharge_date: x.out ? day(x.out) : null, simulated: true })
    P.push(p); db.thresholds[p.id] = {}; db.readings[p.id] = []
    if (x.old) put('admissions', { patient_id: p.id, room: x.old[2], reason: x.old[3], admitted_on: day(x.old[0]), discharged_on: day(x.old[1]) })
    if (x.pending) continue
    put('admissions', { patient_id: p.id, room: x.room ?? 'A-103', reason: x.why, admitted_on: day(x.days), discharged_on: x.out ? day(x.out) : null })
    for (const [role, id] of [['doctor', x.d], ['nurse', x.n]]) put('assignments', { patient_id: p.id, staff_id: id, role, assigned_at: adm.toISOString(), ended_at: null })
    x.rec.forEach(([kind, title, details, data = {}], i) => put('records', { patient_id: p.id, kind, title, details, data, author_id: ['nursing_observation', 'care_record'].includes(kind) ? x.n : x.d, created_at: at((x.out ?? 0) * 24 + Math.max(1, x.days * 24 - 30 - i * 5 - (x.out ?? 0) * 24)), updated_at: null }))
    KEYS.forEach((k, j) => { const b = r1(x.base[j]), w = width[k]; db.thresholds[p.id][k] = { param: k, low: r1(b - w[0]), high: k === 'spo2' ? 100 : r1(b + w[1]), crit_low: r1(b - w[2]), crit_high: k === 'spo2' ? 100 : r1(b + w[3]), updated_at: adm.toISOString() } })
    // The first patient drifts upwards during the last six hours, so the trend page has something to find.
    const ramp = x.drift && ((t, j) => Math.max(0, 1 - (NOW - t) / (6 * H)) * [15, 0, 0, 3.4, -2, 0][j])
    db.readings[p.id] = pastReadings(+adm, NOW - (x.out ?? 0) * D, x.base, x.base, ramp)
    const dev = put('devices', { code: code('MON'), kind: 'monitor', simulated: true, online: inside, last_seen: at((x.out ?? 0) * 24), last_data_at: at((x.out ?? 0) * 24), sensors: {}, patient_id: inside ? p.id : null, staff_id: null, key: null, created_at: adm.toISOString() })
    put('mappings', { device_id: dev.id, patient_id: p.id, staff_id: null, mapped_at: adm.toISOString(), ended_at: x.out ? at(x.out * 24) : null, mapped_by: admin.id })
    if (inside) KEYS.forEach(k => { dev.sensors[k] = { state: 'ok', at: at(0) } })
  }
  put('errors', { device_id: 3, type: 'disconnected', detail: 'No message for 30 seconds', at: at(20) }); put('errors', { device_id: 3, type: 'reconnected', detail: null, at: at(19.9) })

  const note = [] // notifications are collected and then stored in time order
  const tell = (ids, h, category, severity, title, body, link, patient_id, read = h > 20) => ids.forEach(id => id && note.push({ user_id: id, patient_id: patient_id ?? null, category, severity, title, body, link, created_at: at(h), read_at: read ? at(h - 0.2) : null }))
  const place = p => `${p.name}, ${p.code}, room ${p.room || 'not set'}`

  // Earlier emergency events, with matching readings in the graphs
  const events = [
    [0, 'spo2', 91, 'warning', 190, 'Oxygen level rose again after sitting up.'], [2, 'heart_rate', 112, 'critical', 150, 'Rhythm settled within ten minutes.'], [5, 'temperature', 38.2, 'warning', 140, 'Temperature back in range the next morning.'], [0, 'heart_rate', 126, 'critical', 98, 'Settled after rest. No chest pain.'],
    [1, 'temperature', 37.8, 'warning', 74, 'No sign of wound infection.'], [2, 'systolic', 161, 'warning', 52, 'Pressure settled after rest.'], [3, 'temperature', 39.4, 'critical', 44, 'Fever came down. Fluids continued.'], [0, 'resp_rate', 24, 'warning', 27, 'Breathing exercises helped.'], [2, 'heart_rate', 95, 'warning', 5, null], [3, 'temperature', 38.6, 'warning', 3, null]
  ]
  for (const [i, param, reading, severity, h, outcome] of events) {
    const p = P[i], t = db.thresholds[p.id][param], T = NOW - h * H, k = KEYS.indexOf(param) + 1, { label, unit } = PARAMS[param], mins = m => new Date(T + m * 60e3).toISOString()
    const rows = db.readings[p.id], near = rows.reduce((a, b) => Math.abs(b[0] - T) < Math.abs(a[0] - T) ? b : a), usual = near[k]
    for (let m = 0; m <= 30; m += 5) { const v = [...near]; v[0] = T + m * 60e3; v[k] = clean(param, reading + (usual - reading) * m / 30); rows.push(v) }
    db.readings[p.id] = rows.sort((a, b) => a[0] - b[0])
    const a = put('alerts', { code: code(`EVT-${year}`, 4), patient_id: p.id, param, reading, ref_low: t.low, ref_high: t.high, severity, source: 'simulated', room: p.room ?? 'A-103', doctor_id: p.doctor_id, nurse_id: p.nurse_id, detected_at: mins(0), status: outcome ? 'resolved' : 'acknowledged', ack_by: p.nurse_id, ack_at: mins(3), ack_via: 'dashboard', resolved_by: outcome ? p.doctor_id : null, resolved_at: outcome ? mins(55) : null })
    const log = (event, m, user_id = null, detail = null) => put('alertHistory', { alert_id: a.id, event, user_id, detail, at: mins(m) })
    log('created', 0); for (const id of [p.doctor_id, p.nurse_id]) { put('deliveries', { alert_id: a.id, user_id: id, channel: 'dashboard', status: 'delivered', error: null, updated_at: mins(0) }); log('delivered', 0, id, 'Dashboard') }
    log('acknowledged', 3, p.nurse_id, 'dashboard')
    put('alertNotes', { alert_id: a.id, author_id: p.nurse_id, kind: 'nursing', body: 'Went to the patient, checked the sensor and repeated the reading.', created_at: mins(6) }); log('note added', 6, p.nurse_id, 'nursing')
    if (outcome) { put('alertNotes', { alert_id: a.id, author_id: p.doctor_id, kind: 'recovery', body: outcome, created_at: mins(55) }); log('resolved', 55, p.doctor_id) }
    tell([p.doctor_id, p.nurse_id], h, severity, severity, `${severity === 'critical' ? 'Critical' : 'Warning'}: ${label} ${reading} ${unit}`, `${place(p)}. Configured range ${t.low} to ${t.high}. Simulated reading.`, `/alerts/${a.id}`, p.id, true)
    tell([p.user_id], h, severity, 'warning', `${label} is outside your set range`, `The reading was ${reading} ${unit}. Your care team is shown this alert. Simulated reading.`, `/alerts/${a.id}`, p.id)
  }

  // Sample reports. The PDF itself is drawn from these values when it is opened.
  const cbc = (hb, wbc, plt, glu, crp) => [['Hemoglobin', hb, 'g/dL', 13, 17], ['WBC count', wbc, 'cells/cumm', 4000, 11000], ['Platelet count', plt, 'lakh/cumm', 1.5, 4.5], ['Fasting glucose', glu, 'mg/dL', 70, 100], ['C-reactive protein', crp, 'mg/L', null, 6]]
  const reports = [
    [0, 'blood', 11, 'Demo_Arun_blood_test_1.pdf', cbc(12.4, 13800, 2.9, 148, 42), 9, 'Raised white cell count and CRP. Clinical review advised.'], [0, 'blood', 2, 'Demo_Arun_blood_test_2.pdf', cbc(12.9, 9600, 2.7, 131, 14), 3, 'Values lower than in the earlier sample.'],
    [0, 'urine', 8, 'Demo_Arun_urine_test.pdf', [['Specific gravity', 1.018, 'ratio', 1.005, 1.03], ['Pus cells', 3, '/hpf', 0, 5]], 9, null],
    [1, 'blood', 4, 'Demo_Meena_blood_test.pdf', cbc(11.6, 8400, 2.4, 92, 9).map(x => x[0] === 'Hemoglobin' ? [...x.slice(0, 3), 12, 15] : x), 9, null],
    [2, 'ecg', 7, 'Demo_Rahim_ECG.pdf', [['Ventricular rate', 72, 'bpm', 60, 100], ['PR interval', 168, 'msec', 120, 200], ['QRS duration', 94, 'msec', 70, 110]], 9, 'Example trace for demonstration only.'],
    [3, 'laboratory', 1, 'Demo_Kavya_fever_panel.pdf', [['WBC count', 12100, 'cells/cumm', 4000, 11000], ['Platelet count', 1.9, 'lakh/cumm', 1.5, 4.5], ['C-reactive protein', 28, 'mg/L', null, 6]], 0, null],
    [5, 'blood', 8, 'Demo_Selvam_blood_test.pdf', cbc(13.8, 10200, 2.6, 96, 11), 9, null]
  ]
  for (const [i, category, d, filename, rows, verified, remarks] of reports) {
    const p = P[i], h = d * 24 - 4, r = put('reports', { patient_id: p.id, category, test_date: day(d), filename, mime: 'application/pdf', uploaded_by: p.doctor_id, uploaded_at: at(h), extraction: 'done', method: 'PDF text', remarks, sample: true })
    rows.forEach(([name, value, unit, ref_low, ref_high], j) => put('results', { report_id: r.id, name, value: String(value), value_num: value, unit, ref_low, ref_high, confidence: 0.95, verified_by: j < verified ? p.doctor_id : null, verified_at: j < verified ? at(h - 1) : null }))
    tell([p.user_id], h, 'report_new', 'info', 'A new report is available', filename, '/my/reports', p.id)
    if (verified < rows.length) tell([p.doctor_id], h, 'report_verify', 'info', `${rows.length - verified} report result${rows.length - verified > 1 ? 's' : ''} to verify`, `${place(p)}.`, `/patients/${p.id}/reports`, p.id, false)
  }

  // Appointments around now, on whole hours
  const slot = (d, hour) => { const t = new Date(NOW + d * D); t.setHours(hour, 0, 0, 0); return t.toISOString() }
  for (const [i, doc, when, status] of [[5, DOC, slot(-1, 11), 'completed'], [0, DOC2, slot(0, 17), 'booked'], [6, DOC, slot(1, 10), 'booked'], [5, DOC, slot(5, 11), 'booked'], [2, DOC2, slot(2, 15), 'booked'], [1, DOC, slot(-3, 16), 'cancelled']]) put('appointments', { patient_id: P[i].id, doctor_id: doc, at: when, status, created_by: REC })
  tell([REC, DOC], 6, 'appointment', 'info', 'Appointment booked', `${P[6].name}, ${P[6].code}, with Dr. Demo Anand, tomorrow at 10:00.`, '/appointments', P[6].id); tell([P[6].user_id], 6, 'appointment', 'info', 'Appointment booked', 'With Dr. Demo Anand, tomorrow at 10:00.', '/appointments', P[6].id)

  const desk = p => `/patients?search=${p.code}`
  for (const [i, x] of people.entries()) {
    const p = P[i]
    if (x.pending) { tell([REC], 7, 'registration', 'info', 'New online registration', `${p.name}, ${p.code}, is waiting for admission.`, desk(p), p.id, false); continue }
    tell([REC], x.days * 24, 'admission', 'info', 'Patient admitted', `${p.name}, ${p.code}, room ${x.room ?? 'A-103'}.`, desk(p), p.id); tell([x.d], x.days * 24, 'doctor_assignment', 'info', 'A patient was assigned to you', `${place(p)}.`, `/patients/${p.id}`, p.id); tell([x.n], x.days * 24, 'nurse_assignment', 'info', 'A patient was assigned to you', `${place(p)}.`, `/patients/${p.id}`, p.id)
    tell([p.user_id], x.days * 24, 'admission', 'info', 'You have been admitted', `Room ${x.room ?? 'A-103'}.`, '/my/admission', p.id)
    if (x.out) { tell([REC], x.out * 24, 'discharge', 'info', 'Patient discharged', `${p.name}, ${p.code}.`, desk(p), p.id); tell([x.d, x.n], x.out * 24, 'discharge', 'info', 'Patient discharged', `${p.name}, ${p.code}.`, `/patients/${p.id}`, p.id) }
  }
  tell([admin.id], 26, 'device_offline', 'info', 'Demonstration data created', 'Accounts, patients, devices and readings on this site are simulated.', '/system', null, false)
  note.sort((a, b) => a.created_at.localeCompare(b.created_at)).forEach(n => put('notifications', n))

  const log = (h, user_id, action, p, type = p ? 'patient' : null, record = p?.id, detail = {}) => ({ user_id, patient_id: p?.id ?? null, action, detail, record_type: type, record_id: record == null ? null : String(record), at: at(h) })
  const lines = [log(30, admin.id, 'Signed in'), log(8, REC, 'Signed in'), log(5, DOC, 'Signed in'), log(4, N1, 'Signed in')]
  people.forEach((x, i) => { const p = P[i]; if (x.pending) return lines.push(log(7, p.user_id, 'Registered patient', p)); lines.push(log(x.days * 24, REC, 'Registered patient', p), log(x.days * 24, REC, 'Admitted patient', p, 'patient', p.id, { room: x.room ?? 'A-103' }), log(x.days * 24 - 1, x.d, 'Changed monitoring limits', p)); if (x.out) lines.push(log(x.out * 24, REC, 'Discharged patient', p)) })
  db.devices.forEach(d => lines.push(log((NOW - new Date(d.created_at)) / H, admin.id, 'Registered device', null, 'device', d.id)))
  db.alerts.forEach(a => { const h = (NOW - new Date(a.ack_at)) / H; lines.push(log(h, a.ack_by, 'Acknowledged alert', get(a.patient_id), 'event', a.id, { event: a.code })); if (a.resolved_at) lines.push(log((NOW - new Date(a.resolved_at)) / H, a.resolved_by, 'Resolved event', get(a.patient_id), 'event', a.id, { event: a.code })) })
  db.reports.forEach(r => lines.push(log((NOW - new Date(r.uploaded_at)) / H, r.uploaded_by, 'Uploaded report', get(r.patient_id), 'report', r.id, { filename: r.filename })))
  function get(id) { return P.find(p => p.id === id) }
  lines.sort((a, b) => a.at.localeCompare(b.at)).forEach(l => put('audit', l))
}
