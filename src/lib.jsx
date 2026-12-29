import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { connect, request } from './demo'

// Frontend-only version: requests are answered by src/demo inside this browser. No server is called.
export async function api(url, method = 'GET', body) {
  try { return await request(url, method, body) }
  catch (e) { if (e.status === 401 && !url.startsWith('/auth')) window.dispatchEvent(new Event('mw-signed-out')); throw e }
}

const bus = new EventTarget()
export const useBus = (name, fn) => {
  const ref = useRef(fn); ref.current = fn
  useEffect(() => { const h = e => ref.current(e.detail); bus.addEventListener(name, h); return () => bus.removeEventListener(name, h) }, [name])
}
const fire = (name, detail) => bus.dispatchEvent(new CustomEvent(name, { detail }))

// Loads a URL and loads it again when one of the live events arrives.
export function useApi(url, events = []) {
  const [state, set] = useState({ data: null, error: null })
  const latest = useRef(url); latest.current = url
  const reload = useCallback(async () => {
    if (!url) return
    try { const data = await api(url); if (latest.current === url) set({ data, error: null, url }) }
    catch (e) { if (latest.current === url) set(s => ({ data: s.url === url ? s.data : null, error: e.message, url })) }
  }, [url])
  useEffect(() => { reload() }, [reload])
  useEffect(() => { events.forEach(e => bus.addEventListener(e, reload)); return () => events.forEach(e => bus.removeEventListener(e, reload)) }, [reload, events.join()])
  return { ...state, reload }
}

// Seconds after which a value stops being current. The list is loaded at start.
let STALE = {}
export const setParams = p => { STALE = Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v.stale])) }
export const App = createContext(null)
export const useApp = () => useContext(App)
const Live = createContext({ vitals: {}, alerts: [], online: false, unread: 0 })
export const useLive = () => useContext(Live)

export function LiveProvider({ user, children }) {
  const { toast } = useApp(), [unread, setUnread] = useState(0), [vitals, setVitals] = useState({}), [alerts, setAlerts] = useState([]), online = true, [lost, setLost] = useState([])
  const clinical = ['doctor', 'nurse', 'patient'].includes(user.role)
  const refresh = useCallback(() => clinical ? api('/alerts?open=1').then(setAlerts).catch(() => {}) : null, [clinical])
  const count = useCallback(() => api('/notifications/count').then(r => setUnread(r.unread)).catch(() => {}), [])
  useEffect(() => {
    refresh(); count()
    return connect(user.id, {
      notification: n => { count(); fire('notification'); if (n.severity !== 'critical' && !['doctor', 'nurse'].includes(user.role)) toast(n.title); else if (n.severity === 'info') toast(n.title) },
      vitals: v => setVitals(o => {
        const p = o[v.patientId] || { values: {}, status: {}, times: {}, sensors: {} }, st = Object.fromEntries(Object.keys(v.values).map(k => [k, v.status[k]]))
        return { ...o, [v.patientId]: { ts: v.ts, source: v.source, sensors: { ...p.sensors, ...v.sensors }, values: { ...p.values, ...v.values }, status: { ...p.status, ...st }, times: { ...p.times, ...Object.fromEntries(Object.keys(v.values).map(k => [k, v.ts])) } } }
      }),
      alert: a => { setAlerts(l => [a, ...l.filter(x => x.id !== a.id)]); fire('alerts-changed') },
      'alerts-changed': () => { refresh(); fire('alerts-changed') },
      'reports-changed': () => fire('reports-changed'),
      device: d => { if (d.patientId) setLost(l => d.online ? l.filter(x => x.patientId !== d.patientId) : [...l.filter(x => x.patientId !== d.patientId), d]); fire('device') },
      signedOut: () => window.dispatchEvent(new Event('mw-signed-out'))
    })
  }, [user.id, clinical, refresh, count, toast])
  return <Live.Provider value={{ vitals, alerts, online, lost, refresh, unread, count, dismissLost: id => setLost(l => l.filter(x => x.patientId !== id)) }}>{children}</Live.Provider>
}

// Joins the loaded patient with newer live readings.
export function merge(p, live) {
  if (!p) return p
  const v = live?.vitals?.[p.id], linkDown = live?.online === false
  if (!v || (p.latest && new Date(v.ts) < new Date(p.latest.ts))) return { ...p, linkDown }
  return { ...p, linkDown, device: p.device && { ...p.device, sensors: { ...p.device.sensors, ...v.sensors } }, latest: { ts: v.ts, source: v.source, values: { ...p.latest?.values, ...v.values }, times: { ...p.latest?.times, ...v.times } }, status: { ...p.status, ...v.status } }
}
// live, disconnected, invalid, nodata or stale. Anything but live must never look like a current normal reading.
export function dataState(p, k, now) {
  const at = p.latest?.times?.[k], age = at ? now - new Date(at) : Infinity, s = p.device?.sensors?.[k]
  if (!p.device) return at ? 'stale' : 'nodata'
  if (!p.device.online || (p.linkDown && age > 45e3)) return 'disconnected'
  if (s?.state === 'invalid') return 'invalid'
  if (s?.state === 'missing' || !at) return 'nodata'
  return s?.state === 'stale' || age > (STALE[k] || 45) * 1000 ? 'stale' : 'live'
}
export function current(p, now) {
  const keys = Object.keys(p.status || {}), st = keys.map(k => p.status[k])
  if (st.includes('critical')) return 'critical'
  const ds = keys.filter(k => p.thresholds?.[k] || p.latest?.values?.[k] != null).map(k => dataState(p, k, now))
  if (!ds.length) return p.device && !p.device.online ? 'disconnected' : 'nodata'
  if (ds.includes('disconnected')) return 'disconnected'
  return st.includes('warning') ? 'warning' : ['invalid', 'nodata', 'stale'].find(s => ds.includes(s)) || (st.includes('unset') ? 'unset' : 'normal')
}
export const usePatients = (search = '') => { const live = useLive(), q = useApi(`/patients?search=${encodeURIComponent(search)}`, ['alerts-changed', 'resync', 'device']); return { ...q, data: q.data?.map(p => merge(p, live)) } }
export const usePatient = id => { const live = useLive(), q = useApi(id && `/patients/${id}`, ['resync', 'device', 'alerts-changed']); return { ...q, data: merge(q.data, live) } }

export function useNow(ms = 1000) {
  const [n, set] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => set(Date.now()), ms); return () => clearInterval(t) }, [ms])
  return n
}
export const fmt = d => d ? new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Not recorded'
export const fmtDay = d => d ? new Date(d + 'T00:00').toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Not recorded'
export const ago = (d, now = Date.now()) => {
  if (!d) return 'never'
  const s = Math.max(0, Math.round((now - new Date(d)) / 1000))
  return s < 60 ? `${s} s ago` : s < 3600 ? `${Math.floor(s / 60)} min ago` : s < 86400 ? `${Math.floor(s / 3600)} h ago` : `${Math.floor(s / 86400)} days ago`
}
export const cap = s => s[0].toUpperCase() + s.slice(1).replaceAll('_', ' ')
export const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60e3).toISOString().slice(0, 10)
