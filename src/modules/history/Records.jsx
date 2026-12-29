import { useState } from 'react'
import { api, fmt, fmtDay, useApi, useApp } from '../../lib'
import { Button, Form, Load, Modal, Panel } from '../../ui'

export const KINDS = { condition: 'Previous and current conditions', allergy: 'Allergies', surgery: 'Surgeries', treatment: 'Treatment records', medication: 'Medication', clinical_note: 'Clinical notes', observation: 'Clinical observations', nursing_observation: 'Nursing observations', care_record: 'Patient care records', lifestyle: 'Lifestyle', diet: 'Diet and nutrition' }
const SHOW = { doctor: Object.keys(KINDS), nurse: ['allergy', 'medication', 'nursing_observation', 'care_record'], patient: ['condition', 'allergy', 'surgery', 'treatment', 'medication', 'lifestyle', 'diet'] }
const ONE = { condition: 'condition', allergy: 'allergy', surgery: 'surgery', treatment: 'treatment', medication: 'medicine', clinical_note: 'note', observation: 'observation', nursing_observation: 'observation', care_record: 'care record', lifestyle: 'entry', diet: 'entry' }
export default function Records({ p, kinds }) {
  const { user, toast } = useApp(), q = useApi(`/patients/${p.id}/records`), [edit, setEdit] = useState(null)
  const writable = k => user.role === 'doctor' ? !['nursing_observation', 'care_record'].includes(k) : user.role === 'nurse' && ['nursing_observation', 'care_record'].includes(k)
  const fields = k => [{ name: 'title', label: k === 'medication' ? 'Medicine name' : 'Title', required: true, wide: true }, ...(k === 'medication' ? [{ name: 'dosage', label: 'Dosage' }, { name: 'frequency', label: 'Frequency' }, { name: 'start_date', label: 'Start date', type: 'date' }, { name: 'end_date', label: 'End date', type: 'date' }] : k === 'surgery' ? [{ name: 'date', label: 'Date of surgery', type: 'date' }] : []), { name: 'details', label: 'Details', type: 'area', wide: true }]
  const save = async ({ title, details, ...data }) => { await api(`/patients/${p.id}/records${edit.id ? `/${edit.id}` : ''}`, edit.id ? 'PUT' : 'POST', { kind: edit.kind, title, details, data }); toast('Saved'); setEdit(null); q.reload() }
  return <Load q={q}>{rows => <div className="grid items-start gap-5 lg:grid-cols-2">{SHOW[user.role].filter(k => !kinds || kinds.includes(k)).map(k => { const list = rows.filter(r => r.kind === k); return (
    <Panel key={k} title={KINDS[k]} action={writable(k) && <Button small look="quiet" onClick={() => setEdit({ kind: k })}>Add {ONE[k]}</Button>}>{!list.length ? <p className="text-soft">Nothing recorded.</p> : <ul className="divide-y divide-line">{list.map(r => <li key={r.id} className="py-3 first:pt-0 last:pb-0"><div className="flex justify-between gap-3"><b>{r.title}</b>{writable(k) && <Button look="text" small className="py-0!" onClick={() => setEdit(r)}>Edit</Button>}</div>
      {k === 'medication' && <p>{[r.data.dosage, r.data.frequency].filter(Boolean).join(', ') || 'Dosage not recorded'}. {r.data.start_date && `From ${fmtDay(r.data.start_date)}`}{r.data.end_date ? ` to ${fmtDay(r.data.end_date)}` : r.data.start_date && ', ongoing'}</p>}{r.data.date && <p>{fmtDay(r.data.date)}</p>}{r.details && <p className="whitespace-pre-wrap">{r.details}</p>}
      <p className="mt-1 text-sm text-soft">{r.author || 'Unknown'}, {fmt(r.created_at)}{r.updated_at && `, edited ${fmt(r.updated_at)}`}</p></li>)}</ul>}</Panel>) })}
    {edit && <Modal title={`${edit.id ? 'Edit' : 'Add'} ${ONE[edit.kind]}`} onClose={() => setEdit(null)}><Form fields={fields(edit.kind)} initial={{ title: edit.title, details: edit.details, ...edit.data }} submit="Save" onSubmit={save} onCancel={() => setEdit(null)} /></Modal>}</div>}</Load>
}

