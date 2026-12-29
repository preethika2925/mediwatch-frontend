// The demonstration "database": one object kept in this browser's localStorage and shared by its tabs.
import { seed } from './seed.js'

const KEY = 'mw-demo-data', REV = 'mw-demo-rev'
let db = null, rev = null, memoryOnly = false
const queue = []
const channel = 'BroadcastChannel' in window ? new BroadcastChannel('mw-demo') : null
const listeners = new Set()

export const now = () => new Date().toISOString()
export const newId = table => { db.seq[table] = (db.seq[table] || 0) + 1; return db.seq[table] }
export const nextCode = (prefix, pad = 3) => `${prefix}-${String(newId(`code:${prefix}`)).padStart(pad, '0')}`
export const add = (table, row) => { const r = { id: newId(table), ...row }; db[table].push(r); return r }
export const get = (table, id) => db[table].find(x => x.id === id)

function load() {
  if (memoryOnly) return
  try {
    const r = localStorage.getItem(REV)
    if (db && r === rev) return
    const raw = r && localStorage.getItem(KEY), saved = raw && JSON.parse(raw)
    if (saved?.version === 1) { db = saved; rev = r } else db = null
  } catch { db = null }
}
function trim() { // keeps the stored data small enough for a browser
  const newest = (t, n) => { if (db[t].length > n) db[t] = db[t].slice(-n) }
  newest('audit', 800); newest('notifications', 1200); newest('errors', 300)
}
function save() {
  if (memoryOnly) return
  trim(); rev = Math.random().toString(36).slice(2)
  try { localStorage.setItem(KEY, JSON.stringify(db)); localStorage.setItem(REV, rev) } catch { memoryOnly = true } // storage full or blocked: keep working in this tab
}
// Runs one change from start to end, saves it, then tells every open tab.
export function tx(fn) {
  load()
  if (!db) { db = { version: 1, seq: {} }; seed(db); save() }
  try { const out = fn(db); save(); return out === undefined ? out : structuredClone(out) }
  catch (e) { // a refused change leaves nothing behind
    if (e.keep) save(); else { queue.length = 0; if (!memoryOnly) { db = null; rev = null } }
    throw e
  } finally { for (const m of queue.splice(0)) { listeners.forEach(f => f(m)); channel?.postMessage(m) } }
}
export const emit = (ids, event, data) => queue.push(structuredClone({ ids: [...new Set(ids.filter(Boolean))], event, data }))
export const listen = f => { listeners.add(f); return () => listeners.delete(f) }
if (channel) channel.onmessage = e => listeners.forEach(f => f(e.data))

// ---- Uploaded report files stay in this browser too ----
const files = new Map()
const store = mode => new Promise((ok, no) => {
  const r = indexedDB.open('mw-demo-files', 1)
  r.onupgradeneeded = () => r.result.createObjectStore('files')
  r.onerror = () => no(r.error); r.onsuccess = () => ok(r.result.transaction('files', mode).objectStore('files'))
})
const done = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })
export async function saveFile(key, blob) { files.set(key, blob); try { await done((await store('readwrite')).put(blob, key)) } catch { /* kept in memory for this visit */ } }
export async function readFile(key) { return files.get(key) || done((await store('readonly')).get(key)).catch(() => null) }

export async function resetAll() {
  try { await done((await store('readwrite')).clear()) } catch { /* nothing stored */ }
  files.clear(); db = null; rev = null
  try { localStorage.removeItem(KEY); localStorage.removeItem(REV) } catch { /* storage blocked */ }
  channel?.postMessage({ ids: [], event: 'reset' })
}
