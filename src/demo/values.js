export const clean = (k, v) => k === 'temperature' ? Math.round(v * 10) / 10 : Math.round(Math.min(v, k === 'spo2' ? 100 : v))
