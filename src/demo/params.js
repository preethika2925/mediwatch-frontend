// min/max are sensor plausibility limits: readings outside are rejected as faults.
// They are NOT clinical thresholds. Those are set per patient by the doctor.
// stale: seconds after which the last reading no longer counts as current. A cuff measures less often than a pulse sensor.
export const PARAMS = {
  heart_rate: { label: 'Heart rate', unit: 'BPM', min: 20, max: 300, stale: 45 },
  systolic: { label: 'Systolic blood pressure', unit: 'mmHg', min: 40, max: 300, stale: 900 },
  diastolic: { label: 'Diastolic blood pressure', unit: 'mmHg', min: 20, max: 200, stale: 900 },
  resp_rate: { label: 'Respiratory rate', unit: 'breaths/min', min: 2, max: 80, stale: 45 },
  spo2: { label: 'SpO2', unit: '%', min: 40, max: 100, stale: 45 },
  temperature: { label: 'Body temperature', unit: '°C', min: 25, max: 45, stale: 300 }
}
export const KEYS = Object.keys(PARAMS)
export const OFFLINE_SECONDS = 30

export function statusOf(value, t) {
  if (value == null) return 'none'
  if (!t) return 'unset'
  if (value < t.crit_low || value > t.crit_high) return 'critical'
  if (value < t.low || value > t.high) return 'warning'
  return 'normal'
}

// A number is a reading, null means "the sensor has no reading", and a missing name means "not sent this time".
export function validate(body) {
  const values = {}, rejected = {}, missing = []
  for (const k of KEYS) {
    if (!(k in body)) continue
    const v = body[k], p = PARAMS[k]
    if (v === null) missing.push(k)
    else if (typeof v !== 'number' || !Number.isFinite(v)) rejected[k] = 'not a number'
    else if (v < p.min || v > p.max) rejected[k] = `outside sensor limits ${p.min}-${p.max}`
    else values[k] = v
  }
  if (values.systolic != null && values.diastolic != null && values.systolic <= values.diastolic) {
    rejected.systolic = rejected.diastolic = 'systolic must be higher than diastolic'
    delete values.systolic; delete values.diastolic
  }
  return { values, rejected, missing }
}
