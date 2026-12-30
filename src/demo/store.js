// The demonstration "database": one object kept in this browser (IndexedDB) and shared by its tabs.
import { seed } from './seed.js'

let db = null, rev = null, memoryOnly = false, touched = false
const queue = []
const channel = 'BroadcastChannel' in window ? new BroadcastChannel('mw-demo') : null
const listeners = new Set()

export const touch = () => { touched = true } // for changes that add no new row
export const now = () => new Date().toISOString()
export const newId = table => { touched = true; db.seq[table] = (db.seq[table] || 0) + 1; return db.seq[table] }
export const nextCode = (prefix, pad = 3) => `${prefix}-${String(newId(`code:${prefix}`)).padStart(pad, '0')}`
export const add = (table, row) => { const r = { id: newId(table), ...row }; db[table].push(r); return r }
export const get = (table, id) => db[table].find(x => x.id === id)

function trim() { // keeps the stored data small enough for a browser
  const newest = (t, n) => { if (db[t].length > n) db[t] = db[t].slice(-n) }
  newest('audit', 800); newest('notifications', 1200); newest('errors', 300)
}
const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })
let opening = null
const base = () => opening ||= new Promise((ok, no) => {
  const r = indexedDB.open('mw-demo', 1)
  r.onupgradeneeded = () => r.result.createObjectStore('data')
  r.onerror = r.onblocked = () => no(r.error)
  r.onsuccess = () => { r.result.onclose = () => { opening = null }; ok(r.result) }
})
// fn changes the data in one go. Returns whether anything has to be saved.
function apply(fn, out) {
  let fresh = false
  touched = false
  if (!db) { db = { version: 1, seq: {} }; seed(db); fresh = true }
  try { const x = fn(db); out.value = x === undefined ? x : structuredClone(x) }
  catch (e) { out.error = e; if (!e.keep) { queue.length = 0; if (!memoryOnly) { db = null; rev = null }; return false } }
  out.messages = queue.splice(0)
  return fresh || touched || out.messages.length > 0
}
// Runs one change from start to end, saves it, then tells every open tab.
// The browser runs these transactions one after another, also across tabs, so no tab can overwrite another's change.
// With "quiet", nothing is written unless something changed: reading pages costs no storage work.
export async function tx(fn, quiet) {
  const out = {}
  let shelf = null
  if (!memoryOnly) try { shelf = (await base()).transaction('data', 'readwrite') } catch { memoryOnly = true } // storage blocked: keep working in this tab
  if (!shelf) apply(fn, out)
  else {
    const finished = new Promise((ok, no) => { shelf.oncomplete = ok; shelf.onabort = shelf.onerror = () => no(shelf.error) }), s = shelf.objectStore('data')
    finished.catch(() => {})
    const r = await req(s.get('rev'))
    if (!db || r !== rev) { const saved = r && await req(s.get('db')); db = saved?.version === 1 ? saved : null; rev = db ? r : null }
    if (apply(fn, out) || (!quiet && db)) {
      trim(); rev = Math.random().toString(36).slice(2)
      try { s.put(db, 'db'); s.put(rev, 'rev'); await finished } catch { memoryOnly = true } // storage full: keep working in this tab
    }
  }
  for (const m of out.messages || []) { listeners.forEach(f => f(m)); channel?.postMessage(m) }
  if (out.error) throw out.error
  return out.value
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
export async function saveFile(key, blob) { files.set(key, blob); try { await req((await store('readwrite')).put(blob, key)) } catch { /* kept in memory for this visit */ } }
export async function readFile(key) { return files.get(key) || req((await store('readonly')).get(key)).catch(() => null) }

export async function resetAll() {
  try { await req((await store('readwrite')).clear()) } catch { /* nothing stored */ }
  files.clear(); db = null; rev = null
  try { await req((await base()).transaction('data', 'readwrite').objectStore('data').clear()) } catch { /* storage blocked */ }
  channel?.postMessage({ ids: [], event: 'reset' })
}
