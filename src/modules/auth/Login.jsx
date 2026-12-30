import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { api, today, useApp } from '../../lib'
import { Button, Form, Panel } from '../../ui'
import { VITALS } from '../monitoring/Vitals'

export const GENDER = ['Female', 'Male', 'Other'], BLOOD = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']
export const personFields = [
  { name: 'name', label: 'Full name', required: true }, { name: 'dob', label: 'Date of birth', type: 'date', max: today(), required: true },
  { name: 'gender', label: 'Gender', options: GENDER, required: true }, { name: 'phone', label: 'Mobile number', type: 'tel', required: true },
  { name: 'email', label: 'Email address', type: 'email' }, { name: 'blood_group', label: 'Blood group', options: BLOOD },
  { name: 'address', label: 'Address', type: 'area', wide: true }, { name: 'emergency_contact', label: 'Emergency contact', placeholder: 'Name and phone number', wide: true },
  { name: 'medical_history', label: 'Relevant medical history', type: 'area', wide: true }
]
const TRACE = 'M0 90h150l14-18 14 18h26l10 14 18-92 20 128 14-50h28l18-26 22 26h170l14-18 14 18h26l10 14 18-92 20 128 14-50h28l18-26 22 26h200'

function Hero() {
  return (
    <div className="relative flex flex-col justify-between overflow-hidden bg-navy px-6 pt-[max(1.25rem,env(safe-area-inset-top))] pb-5 text-white sm:p-8 lg:p-14">
      <div className="absolute inset-0 opacity-60" style={{ backgroundImage: 'linear-gradient(#ffffff10 1px,transparent 1px),linear-gradient(90deg,#ffffff10 1px,transparent 1px)', backgroundSize: '26px 26px' }} />
      <div className="relative flex items-center gap-3"><img src="/logo.svg" alt="" className="size-9 sm:size-11" /><span className="font-display text-xl sm:text-2xl font-extrabold">MediWatch AI</span></div>
      <div className="relative pt-4 sm:py-10 max-lg:short:py-3"><h1 className="text-2xl leading-[1.12] font-extrabold sm:max-w-[14ch] sm:text-4xl sm:leading-[1.08] max-lg:short:max-w-none max-lg:short:text-2xl lg:text-6xl">Intelligent Monitoring. Immediate Response. Better Patient Care.</h1>
        <svg viewBox="0 0 900 160" className="mt-3 w-full max-sm:h-12 sm:mt-10 max-lg:short:hidden" aria-hidden><path d={TRACE} fill="none" stroke="#5DB0FF" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" /></svg></div>
      <ul className="relative hidden flex-wrap sm:flex max-lg:short:hidden gap-x-6 gap-y-3 text-[#c9dcf2]">{VITALS.map(v => <li key={v.key} className="flex items-center gap-2"><v.Icon size={20} aria-hidden />{v.name}</li>)}</ul>
    </div>
  )
}

export default function Login() {
  const { setUser, meta, toast } = useApp(), [mode, setMode] = useState('login'), [code, setCode] = useState(''), [fill, setFill] = useState({}), [demoCode, setDemoCode] = useState(''), nav = useNavigate()
  const demo = [['Doctor', 'DOC-001'], ['Nurse', 'NUR-001'], ['Receptionist', 'REC-001'], ['Patient', meta?.patient_code || ''], ['Administrator', 'ADM-001']]
  const back = <Button look="text" small onClick={() => setMode('login')} className="mb-4 -ml-1"><ArrowLeft size={16} />Back to sign in</Button>
  const pass = (name, label) => ({ name, label, type: 'password', required: true, auto: 'new-password', hint: 'At least 8 characters' })
  return (
    <div className="grid min-h-dvh max-lg:grid-rows-[auto_1fr] lg:grid-cols-[1.1fr_1fr]"><Hero />
      <main className="flex justify-center p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] lg:items-center"><div className={mode === 'register' ? 'w-full max-w-xl' : 'w-full max-w-md'}>
        {mode === 'login' && <><h2 className="mb-1 text-3xl">Sign in</h2><p className="mb-6 text-soft">Use the ID your hospital gave you.</p>
          <Form one key={fill.code} initial={fill} submit="Sign in" fields={[{ name: 'code', label: 'Patient ID or user ID', required: true, auto: 'username' }, { name: 'password', label: 'Password', type: 'password', required: true, auto: 'current-password' }]}
            onSubmit={async v => { const u = await api('/auth/login', 'POST', v); nav('/'); setUser(u) }} />
          <div className="mt-4 flex flex-wrap justify-between gap-x-3"><Button look="text" onClick={() => setMode('forgot')}>Forgot password</Button><Button look="text" onClick={() => setMode('register')}>Register as a patient</Button></div>
          {meta?.demo && <Panel plain className="mt-6"><p className="mb-3 font-semibold">Demonstration accounts</p><div className="flex flex-wrap gap-2">{demo.map(([r, c]) => <Button key={c} small look="quiet" onClick={() => setFill({ code: c, password: 'Demo@2026' })}>{r}</Button>)}</div><p className="mt-3 text-sm text-soft">Choose a role to fill in the form. All demo patients and readings are simulated.</p></Panel>}</>}
        {mode === 'register' && <>{back}<h2 className="mb-1 text-3xl">Register as a patient</h2><p className="mb-6 text-soft">Reception will confirm your admission, room and care team. Staff accounts are created by the hospital administrator.</p>
          <Form submit="Create account" fields={[...personFields, pass('password', 'Password')]} onSubmit={async v => { const r = await api('/auth/register', 'POST', v); setCode(r.code); setMode('done') }} /></>}
        {mode === 'done' && <><h2 className="mb-3 text-3xl">Your account is ready</h2><p className="text-soft">Your patient ID is</p><p className="num my-2 text-3xl font-extrabold text-medical">{code}</p><p className="mb-6 text-soft">Write it down. You need it every time you sign in.</p><Button onClick={() => { setFill({ code }); setMode('login') }}>Go to sign in</Button></>}
        {mode === 'forgot' && <>{back}<h2 className="mb-1 text-3xl">Reset your password</h2>{!meta?.email && <p className="mt-3 rounded-lg bg-[#fff4d1] px-3 py-2 font-medium text-warnink">This demonstration does not send email. The reset code is shown on the next screen.</p>}<p className="my-4 text-soft">{meta?.email ? 'Enter your ID. If it exists and has an email address, a reset code is sent there.' : 'Enter your ID to continue.'}</p>
          <Form one submit={meta?.email ? 'Send reset code' : 'Continue'} fields={[{ name: 'code', label: 'Patient ID or user ID', required: true }]} onSubmit={async v => { setDemoCode((await api('/auth/forgot', 'POST', v)).demo_code || ''); setCode(v.code); setMode('reset') }} /></>}
        {mode === 'reset' && <>{back}<h2 className="mb-6 text-3xl">Enter the reset code</h2><p className="mb-4 rounded-lg bg-[#fff4d1] px-3 py-2 font-medium text-warnink">{demoCode ? <>Demonstration code: <b className="num">{demoCode}</b>. A real system would send it by email.</> : 'No active account has this ID, so there is no code. Go back and check it.'}</p><Form one submit="Set new password" fields={[{ name: 'reset', label: 'Reset code', required: true, auto: 'one-time-code' }, pass('password', 'New password')]}
          onSubmit={async v => { await api('/auth/reset', 'POST', { ...v, code }); toast('Password changed. Sign in with the new one.'); setFill({ code }); setMode('login') }} /></>}
      </div></main></div>
  )
}
export function ChangePassword({ first }) {
  const { setUser, toast } = useApp()
  const form = <Form one submit="Set new password" fields={[{ name: 'current', label: first ? 'Temporary password' : 'Current password', type: 'password', required: true }, { name: 'password', label: 'New password', type: 'password', required: true, hint: 'At least 8 characters', auto: 'new-password' }]}
    onSubmit={async v => { setUser(await api('/auth/password', 'POST', v)); toast('Password changed') }} />
  return first ? <main className="flex min-h-dvh items-center justify-center p-6"><Panel title="Choose your own password" className="w-full max-w-md">{form}</Panel></main> : form
}
