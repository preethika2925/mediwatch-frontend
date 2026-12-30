import { useCallback, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { MotionConfig } from 'framer-motion'
import './index.css'
import { App, LiveProvider, api, setParams } from './lib'
import { Confirm, Empty, Toasts } from './ui'
import Login, { ChangePassword } from './modules/auth/Login'
import Shell from './modules/layout/Shell'
import { DeskDashboard, StaffDashboard } from './modules/dashboards/Dashboards'
import { Analytics, Assigned, LivePage, MyPage, PatientList, PatientPage, RecordHub, ReportsPage, VitalHistory } from './modules/patients/Patients'
import { AlertDetail, AlertsPage } from './modules/emergency/Emergency'
import Notifications from './modules/notifications/Notifications'
import Devices from './modules/devices/Devices'
import Profile from './modules/profile/Profile'
import { Admissions, Appointments, DeskPatients, Discharges, Register, Rooms } from './modules/reception/Reception'
import { AuditLog, Staff, SystemStatus } from './modules/admin/Admin'

const R = (path, element) => <Route key={path} path={path} element={element} />
const care = <>{R('/', <StaffDashboard />)}{R('/patients', <PatientList />)}{R('/patients/:id/:tab?', <PatientPage />)}{R('/assigned', <Assigned />)}{R('/live', <LivePage />)}{R('/alerts', <AlertsPage key="open" open />)}{R('/history', <AlertsPage key="all" />)}{R('/alerts/:id', <AlertDetail />)}{R('/devices', <Devices />)}</>
const hub = (path, title, sub, kinds) => R(path, <RecordHub key={path} path={path} title={title} sub={sub} kinds={kinds} />)
const ROUTES = {
  doctor: <>{care}{R('/analytics', <Analytics />)}{R('/reports', <ReportsPage />)}{R('/appointments', <Appointments />)}
    {hub('/medical-history', 'Medical history', 'Conditions, allergies, surgeries and treatments.', ['condition', 'allergy', 'surgery', 'treatment'])}{hub('/notes', 'Clinical notes', 'Your notes and clinical observations.', ['clinical_note', 'observation'])}
    {hub('/medications', 'Medication records', 'Medicines as recorded by authorised staff.', ['medication'])}{hub('/lifestyle', 'Patient lifestyle', 'Lifestyle, diet and nutrition. Nurses and reception cannot see this.', ['lifestyle', 'diet'])}</>,
  nurse: <>{care}{R('/vital-history', <VitalHistory />)}{hub('/observations', 'Nursing observations', 'What you noticed during care.', ['nursing_observation'])}{hub('/care', 'Patient care records', 'Care that was given.', ['care_record'])}</>,
  receptionist: <>{R('/', <DeskDashboard />)}{R('/register', <Register />)}{R('/patients', <DeskPatients key="all" />)}{R('/search', <DeskPatients key="find" finder />)}{R('/appointments', <Appointments />)}{R('/rooms', <Rooms />)}{R('/admissions', <Admissions />)}{R('/discharge', <Discharges />)}</>,
  patient: <>{R('/', <MyPage tab="overview" />)}{R('/my/:tab', <MyPage />)}{R('/history', <AlertsPage />)}{R('/alerts/:id', <AlertDetail />)}{R('/appointments', <Appointments />)}</>,
  admin: <>{R('/', <Staff />)}{R('/devices', <Devices />)}{R('/audit', <AuditLog />)}{R('/system', <SystemStatus />)}</>
}
function Root() {
  const [user, setUser] = useState(undefined), [meta, setMeta] = useState(null), [toasts, setToasts] = useState([]), [ask, setAsk] = useState(null)
  const toast = useCallback((text, bad) => { const id = Math.random(); setToasts(t => [...t, { id, text, bad }]); setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 4000) }, [])
  const confirm = useCallback(q => new Promise(done => setAsk({ ...q, done: x => { setAsk(null); done(x) } })), [])
  useEffect(() => {
    api('/meta').then(m => { setParams(m.params); setMeta(m) }).catch(() => {}); api('/auth/me').then(setUser).catch(() => setUser(null))
    const out = () => setUser(null); window.addEventListener('mw-signed-out', out); return () => window.removeEventListener('mw-signed-out', out)
  }, [])
  if (user === undefined) return null
  return <App.Provider value={{ user, setUser, meta, toast, toasts, confirm }}><MotionConfig reducedMotion="user">
    {!user ? <Login /> : user.must_change ? <ChangePassword first /> : <LiveProvider key={user.id} user={user}><Routes><Route element={<Shell />}>{ROUTES[user.role]}<Route path="/notifications" element={<Notifications />} /><Route path="/profile" element={<Profile />} /><Route path="*" element={<Empty>This page does not exist.</Empty>} /></Route></Routes></LiveProvider>}
    {ask && <Confirm ask={ask} done={ask.done} />}<Toasts /></MotionConfig></App.Provider>
}
// After an update, an open page may ask for a file that no longer exists: reload once to get the new version.
addEventListener('vite:preloadError', () => { try { const last = Number(sessionStorage.getItem('mw-reload')); if (Date.now() - last > 60e3) { sessionStorage.setItem('mw-reload', Date.now()); location.reload() } } catch { /* storage blocked */ } })
createRoot(document.getElementById('root')).render(<BrowserRouter><Root /></BrowserRouter>)
