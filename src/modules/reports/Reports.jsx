import { useEffect, useRef, useState } from 'react'
import { Download, Eye, Upload } from 'lucide-react'
import { api, fmt, fmtDay, useApi, useApp } from '../../lib'
import { downloadReport, drawPdf, reportFile } from '../../demo'
import { Button, Empty, Form, Load, Modal, Panel, Problem, Table, Tag } from '../../ui'
import { MiniLine } from '../analytics/LazyCharts'

const CATS = [['blood', 'Blood test'], ['urine', 'Urine test'], ['ecg', 'ECG'], ['laboratory', 'Other laboratory'], ['diagnostic', 'Diagnostic report']]
const range = x => x.ref_low != null && x.ref_high != null ? `${x.ref_low}–${x.ref_high}` : x.ref_high != null ? `below ${x.ref_high}` : x.ref_low != null ? `above ${x.ref_low}` : 'Not in report'
const compare = x => x.value_num == null || (x.ref_low == null && x.ref_high == null) ? ['grey', 'Not compared'] : x.ref_low != null && x.value_num < x.ref_low ? ['amber', 'Below lab range'] : x.ref_high != null && x.value_num > x.ref_high ? ['amber', 'Above lab range'] : ['green', 'Within lab range']
const n = v => v === '' || v == null ? null : Number(v)

export default function Reports({ p }) {
  const { user, toast, confirm } = useApp(), q = useApi(`/patients/${p.id}/reports`, ['reports-changed']), [add, setAdd] = useState(false), [preview, setPreview] = useState(null), [edit, setEdit] = useState(null), doctor = user.role === 'doctor'
  const blob = async r => { return URL.createObjectURL(await reportFile(r.id)) }
  const open = r => blob(r).then(url => setPreview({ ...r, url }), e => toast(e.message, true))
  const run = (pr, msg) => pr.then(() => { toast(msg); q.reload() }, e => toast(e.message, true))
  const fields = [{ name: 'name', label: 'Test name', required: true }, { name: 'value', label: 'Result', required: true }, { name: 'unit', label: 'Unit' }, { name: 'ref_low', label: 'Lab range from', type: 'number', step: 'any' }, { name: 'ref_high', label: 'Lab range to', type: 'number', step: 'any' }]
  const body = x => ({ name: x.name, value: x.value, unit: x.unit, ref_low: n(x.ref_low), ref_high: n(x.ref_high) })
  return <div className="space-y-5"><div className="flex flex-wrap items-center justify-between gap-3"><p className="max-w-[70ch] text-soft">Values are read from the file automatically and compared only with the range printed on the report. {doctor ? 'Check each one against the original before verifying it.' : 'Your doctor checks them against the original.'}</p><Button onClick={() => setAdd(true)}><Upload size={18} />Upload report</Button></div>
    <Load q={q}>{list => <><ReportTrends list={list} />{!list.length && <Panel><Empty>No reports yet. Upload a PDF or a clear photo of one.</Empty></Panel>}{list.map(r => (
      <Panel key={r.id} title={r.filename} action={<span className="flex flex-wrap gap-2"><Button small look="quiet" onClick={() => open(r)}><Eye size={16} />Preview</Button><button type="button" onClick={() => downloadReport(r).catch(e => toast(e.message, true))} className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-1.5 text-sm font-semibold text-medical hover:bg-sky"><Download size={16} />Download</button></span>}>
        <p className="mb-3 text-soft">{CATS.find(c => c[0] === r.category)[1]}, tested {fmtDay(r.test_date)}. Uploaded by {r.uploaded_name}, {fmt(r.uploaded_at)}. Patient {r.patient_code}.{r.method && ` Read by ${r.method}.`}</p>
        {r.extraction === 'processing' && <p className="font-semibold text-medical">Reading the report…</p>}{r.extraction === 'failed' && <Problem>The file could not be read automatically. The original is saved. A doctor can enter the results.</Problem>}{r.extraction === 'none' && !r.results.length && <Empty>No result table was found in this file. The original is saved.</Empty>}
        {r.results.length > 0 && <Table head={['Test', 'Result', 'Unit', 'Lab range', 'Compared with lab range', 'Check', ...(doctor ? [''] : [])]} rows={r.results.map(x => ({ key: x.id, cells: [<b>{x.name}</b>, <b className="num">{x.value}</b>, x.unit || 'Not in report', range(x), <Tag tone={compare(x)[0]}>{compare(x)[1]}</Tag>,
          x.verified_at ? <Tag tone="green">Verified by {x.verified_name}</Tag> : x.confidence < 0.8 ? <Tag tone="red">Check manually, low confidence</Tag> : <Tag tone="blue">Awaiting doctor's check</Tag>, ...(doctor ? [<span className="flex flex-wrap gap-x-3">{!x.verified_at && <Button look="text" small onClick={() => run(api(`/reports/${r.id}/results/${x.id}`, 'PUT', body(x)), 'Result verified')}>Verify</Button>}<Button look="text" small onClick={() => setEdit({ report: r.id, ...x })}>Correct</Button><Button look="text" small className="text-critink!" onClick={async () => await confirm({ title: 'Remove this result?', body: `${x.name} ${x.value} ${x.unit || ''} will be taken out of the table. The original file stays.`, action: 'Remove result', danger: true }) && run(api(`/reports/${r.id}/results/${x.id}`, 'DELETE'), 'Result removed')}>Remove</Button></span>] : [])] }))} />}
        {doctor && r.extraction !== 'processing' && <Button className="mt-3" small look="quiet" onClick={() => setEdit({ report: r.id })}>Enter a result</Button>}{r.remarks && <p className="mt-3"><b>Remarks in the report:</b> {r.remarks}</p>}</Panel>))}</>}</Load>
    {add && <Modal title="Upload report" onClose={() => setAdd(false)}><UploadForm p={p} done={() => { setAdd(false); toast('Report uploaded'); q.reload() }} /></Modal>}
    {preview && <Modal wide title={preview.filename} onClose={() => { URL.revokeObjectURL(preview.url); setPreview(null) }}>{preview.mime === 'application/pdf' ? navigator.pdfViewerEnabled && !matchMedia('(pointer: coarse)').matches ? <iframe title={preview.filename} src={preview.url} className="h-[70vh] w-full" /> : <Pages r={preview} /> : <img src={preview.url} alt={preview.filename} className="mx-auto max-h-[70vh]" />}</Modal>}
    {edit && <Modal title={edit.id ? 'Correct and verify result' : 'Enter a result'} onClose={() => setEdit(null)}><Form fields={fields} initial={{ name: edit.name, value: edit.value, unit: edit.unit, ref_low: edit.ref_low ?? '', ref_high: edit.ref_high ?? '' }} submit="Save as verified" onCancel={() => setEdit(null)} onSubmit={async v => { await api(`/reports/${edit.report}/results${edit.id ? `/${edit.id}` : ''}`, edit.id ? 'PUT' : 'POST', body(v)); toast('Result verified'); setEdit(null); q.reload() }} /></Modal>}</div>
}
// Phones and tablets cannot show a PDF inside a page, so its pages are drawn as pictures.
function Pages({ r }) {
  const ref = useRef(), [state, setState] = useState('Opening the report…')
  useEffect(() => { let live = true; fetch(r.url).then(x => x.arrayBuffer()).then(b => drawPdf(b, ref.current, () => live)).then(() => live && setState(null), () => live && setState('This PDF cannot be shown here. Use Download to open it.')); return () => { live = false } }, [r.url])
  return <>{state && <p role="status" className="text-soft">{state}</p>}<div ref={ref} role="img" aria-label={`Pages of ${r.filename}`} className="space-y-3 *:w-full *:border *:border-line" /></>
}
function UploadForm({ p, done }) {
  const [file, setFile] = useState(null)
  return <div className="space-y-4"><div><label htmlFor="file" className="mb-1 block text-sm font-semibold">File</label><input id="file" type="file" accept="application/pdf,image/png,image/jpeg" onChange={e => setFile(e.target.files[0])} className="w-full rounded-lg border border-dashed border-medical bg-sky p-4" /><p className="mt-1 text-sm text-soft">PDF, PNG or JPEG, up to 10 MB</p></div>
    <Form submit="Upload report" fields={[{ name: 'category', label: 'Type of report', options: CATS, required: true }, { name: 'test_date', label: 'Test date', type: 'date', required: true }]} onSubmit={async v => { if (!file) throw new Error('Choose a file to upload'); const f = new FormData(); f.append('category', v.category); f.append('test_date', v.test_date); f.append('file', file); await api(`/patients/${p.id}/reports`, 'POST', f); done() }} /></div>
}
export function ReportTrends({ list, empty }) { // only doctor-verified numbers, same test and same unit
  const g = {}
  list.forEach(r => r.results.forEach(x => { if (x.verified_at && x.value_num != null) (g[`${x.name.toLowerCase()}|${x.unit || ''}`] ||= []).push({ ...x, day: r.test_date }) }))
  const sets = Object.values(g).map(s => s.sort((a, b) => a.day.localeCompare(b.day))).filter(s => new Set(s.map(x => x.day)).size > 1)
  if (!sets.length) return empty ? <Panel><Empty>A comparison appears when the same test has been verified in two reports.</Empty></Panel> : null
  return <Panel title="Change between verified reports"><p className="mb-4 text-soft">Advisory only, not a diagnosis. Ranges are from the latest report.</p><div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">{sets.map(s => { const a = s.at(-2), b = s.at(-1), d = Math.round((b.value_num - a.value_num) * 100) / 100; return <div key={b.id}><h3>{b.name}</h3><p><b className="num text-lg">{a.value} to {b.value}</b> {b.unit} <span className="text-soft">({d > 0 && '+'}{d} since {fmtDay(a.day)})</span></p><MiniLine labels data={s.map(x => ({ t: x.day, v: x.value_num }))} low={b.ref_low} high={b.ref_high} unit={b.unit} /></div> })}</div></Panel>
}
