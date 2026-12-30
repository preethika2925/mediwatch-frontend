// The frontend-only replacement for the server: request() answers api calls, connect() replaces the live socket.
import { z } from 'zod'
import { Fail, PARAM_LIST, audit, me, open, openedReport, report, reportRead, run, tempPassword } from './routes.js'
import { confirmShown, present, tick } from './monitor.js'
import { get, listen, readFile, resetAll, saveFile, tx } from './store.js'
import { DEMO_PASSWORD } from './seed.js'
import { reportPdf } from './pdf.js'

// ---- Session: each tab can hold a different role, and a new tab starts with the last one ----
const KEY = 'mw-demo-session'
let session
const box = s => { try { return window[s] } catch { return null } }
function readSession() {
  if (session !== undefined) return session
  try { const own = box('sessionStorage')?.getItem(KEY); session = JSON.parse(own ?? box('localStorage')?.getItem(KEY) ?? 'null') } catch { session = null }
  if (session) keep(session)
  return session
}
function keep(s) { session = s; try { sessionStorage.setItem(KEY, JSON.stringify(s)); if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY) } catch { /* storage blocked: kept in memory */ } }
const user = () => { const s = readSession(), u = s && get('users', s.id); return u?.active && u.version === s.version ? u : null }
const signedIn = () => { const u = user(); if (!u) throw new Fail(401, 'Sign in to continue'); return u }

// Passwords typed here are never stored as text. The shared demonstration password is stored as "null".
async function hash(code, password) {
  if (password === DEMO_PASSWORD) return null
  const data = `${String(code).trim().toUpperCase()}:${password}`
  if (globalThis.crypto?.subtle) return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data)))].map(x => x.toString(16).padStart(2, '0')).join('')
  let h = 5381; for (const c of data) h = (Math.imul(h, 33) ^ c.charCodeAt(0)) >>> 0
  return `h${h}` // only on plain http addresses, where the browser offers no hashing
}
const nextPatient = db => `MW-HSP-${new Date().getFullYear()}-${String((db.seq[`code:MW-HSP-${new Date().getFullYear()}`] || 0) + 1).padStart(3, '0')}`

async function upload(path, form) {
  const file = form.get('file')
  if (!file || typeof file === 'string') throw new Fail(400, 'Choose a file to upload')
  if (file.size > 10 * 1024 * 1024) throw new Fail(400, 'The file is larger than 10 MB')
  const { extract, sniff } = await import('./extract.js'), buf = new Uint8Array(await file.arrayBuffer()), mime = sniff(buf)
  if (!mime) throw new Fail(400, 'Upload a PDF, PNG or JPEG file')
  const r = await tx(db => run(db, signedIn(), 'POST', path, {}, { category: form.get('category'), test_date: form.get('test_date'), filename: file.name.replace(/[\r\n"\\/]/g, '_').slice(-150), mime }))
  await saveFile(r.id, new Blob([buf], { type: mime }))
  extract(buf, mime).catch(e => { console.warn('The report could not be read:', e.message); return null }).then(x => tx(db => reportRead(db, r.id, x)))
  return r
}

async function answer(url, method, body) {
  const [path, qs] = url.split('?'), query = Object.fromEntries(new URLSearchParams(qs))
  if (path === '/meta') return tx(db => ({ demo: true, email: false, params: PARAM_LIST, patient_code: db.patients[0].code }), true)
  if (path === '/auth/me') return tx(() => me(signedIn()), true)
  if (path === '/auth/login') { const h = await hash(body.code, body.password); return tx(db => { const u = open.login(db, { code: body.code, hash: h }); keep({ id: u.id, version: u.version }); return me(u) }) }
  if (path === '/auth/logout') { await tx(() => { const u = user(); if (u) audit(u.id, null, 'Signed out') }); keep(null); return { ok: true } }
  if (path === '/auth/register') { const h = await hash(await tx(nextPatient), body.password); return tx(db => open.register(db, body, h)) }
  if (path === '/auth/forgot') return tx(db => open.forgot(db, body.code))
  if (path === '/auth/reset') { const h = await hash(body.code, body.password); return tx(db => open.reset(db, body, h)) }
  if (path === '/auth/password') { const code = await tx(() => signedIn().code), a = await hash(code, body.current), b = await hash(code, body.password); return tx(db => { const u = open.change(db, signedIn(), a, b, body.password); keep({ id: u.id, version: u.version }); return me(u) }) }
  if (body instanceof FormData) return upload(path, body)
  const extra = {}
  if (method === 'POST' && (path === '/patients' || path === '/users' || path.endsWith('/reset-password'))) { // these hand out a temporary password
    const code = await tx(db => { const id = Number(path.split('/')[2]); return path === '/patients' ? nextPatient(db) : path === '/users' ? `${{ doctor: 'DOC', nurse: 'NUR', receptionist: 'REC' }[body.role]}-${String((db.seq[`code:${{ doctor: 'DOC', nurse: 'NUR', receptionist: 'REC' }[body.role]}`] || 0) + 1).padStart(3, '0')}` : path.startsWith('/users') ? get('users', id)?.code : get('patients', id)?.code })
    extra.temp = tempPassword(); extra.hash = await hash(code, extra.temp)
  }
  const out = await tx(db => { const u = signedIn(); if (u.must_change) throw new Fail(403, 'Choose a new password first'); return run(db, u, method, path, query, body && JSON.parse(JSON.stringify(body)), extra) }, method === 'GET')
  if (path === '/system/backup') save(out.name, new Blob([await tx(db => JSON.stringify({ ...db, users: db.users.map(({ pw, ...u }) => u), resets: {} }, null, 1))], { type: 'application/json' }))
  return out
}
export async function request(url, method = 'GET', body) {
  try { return await answer(url, method, body) }
  catch (e) {
    if (e instanceof z.ZodError) { const i = e.issues[0]; throw new Fail(400, `${i.path.length ? `${i.path.join(' ').replaceAll('_', ' ')}: ` : ''}${i.message}`) }
    if (!(e instanceof Fail)) console.error(e)
    throw e
  }
}

// ---- Report files ----
export async function reportFile(id) {
  const x = await tx(db => { const u = signedIn(), r = report(db, u, id); openedReport(db, u, r); return { r, p: get('patients', r.patient_id), rows: r.sample ? db.results.filter(y => y.report_id === id) : [] } })
  const file = x.r.sample ? reportPdf(x.r, x.rows, x.p) : await readFile(id)
  if (!file) throw new Error('This file is no longer kept in this browser')
  return file
}
function save(name, blob) { const a = document.createElement('a'), url = URL.createObjectURL(blob); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10e3) }
export const downloadReport = async r => save(r.filename, await reportFile(r.id))
export async function resetDemo() { await resetAll(); keep(null); location.assign('/') }

// ---- Live events, with the same names the socket used ----
export function connect(userId, on) {
  const stop = listen(m => {
    if (m.event === 'reset') return location.assign('/')
    if (!m.ids.includes(userId)) return
    if (m.event === 'signed-out') { tx(() => user()?.id, true).then(ok => ok || on.signedOut()); return }
    if (m.event === 'alert') setTimeout(() => confirmShown(m.data.id, userId)) // this tab has shown it
    on[m.event]?.(m.data)
  })
  const beat = () => { present(userId); tick() }, leave = () => present(userId, false), show = () => document.visibilityState === 'visible' && beat()
  const first = setTimeout(beat), t = setInterval(beat, 5000)
  addEventListener('pagehide', leave); document.addEventListener('visibilitychange', show)
  return () => { stop(); clearTimeout(first); clearInterval(t); removeEventListener('pagehide', leave); document.removeEventListener('visibilitychange', show); leave() }
}

export async function drawPdf(buf, box, live) {
  const { getDocumentProxy } = await import('unpdf'), pdf = await getDocumentProxy(new Uint8Array(buf), { isEvalSupported: false })
  for (let i = 1; i <= Math.min(pdf.numPages, 20) && live(); i++) {
    const page = await pdf.getPage(i), base = page.getViewport({ scale: 1 }), viewport = page.getViewport({ scale: Math.min(1600, Math.max(900, box.clientWidth * devicePixelRatio)) / base.width }), canvas = document.createElement('canvas')
    canvas.width = viewport.width; canvas.height = viewport.height
    await page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport }).promise
    if (live()) box.append(canvas)
  }
}
