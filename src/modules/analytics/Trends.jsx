import { useState } from 'react'
import { BrainCircuit, Minus, TrendingDown, TrendingUp } from 'lucide-react'
import { cap, fmt, useApi } from '../../lib'
import { Button, Load, Panel, Simulated, Tabs } from '../../ui'

export default function Trends({ id }) {
  const [h, setH] = useState('6'), q = useApi(`/patients/${id}/analysis?hours=${h}`), Dir = { rising: TrendingUp, falling: TrendingDown, steady: Minus }
  return <div className="space-y-4"><div className="flex flex-wrap items-center gap-3"><Tabs items={[['6', '6 hours'], ['12', '12 hours'], ['24', '24 hours'], ['72', '3 days']]} value={h} onChange={setH} />{q.data?.simulated && <Simulated />}<Button small look="quiet" onClick={q.reload}>Analyse again</Button></div>
    <p className="rounded-xl bg-sky px-4 py-3 font-medium"><BrainCircuit size={20} className="mr-2 inline text-medical" />Advisory only. This compares readings with the patient's own recent baseline. It is not a diagnosis and needs clinical review.</p>
    <Load q={q}>{d => <><Panel title="Summary"><p className="text-lg">{d.overall}</p><p className="mt-1 text-sm text-soft">Calculated {fmt(d.generatedAt)}. Baseline: the 24 hours before the selected period.</p></Panel>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{d.items.map(i => { const D = Dir[i.direction]; return <Panel key={i.param} title={i.label} className={i.concern ? 'border-warn!' : ''}>{!i.enough ? <p className="text-soft">Not enough readings in this period.</p> : <>
        <div className="flex items-end justify-between gap-2"><p><span className="text-sm text-soft">Baseline</span><b className="num block text-2xl">{i.previous}</b></p><p className="flex items-center gap-1 pb-1 font-semibold"><D size={20} />{cap(i.direction)}</p><p className="text-right"><span className="text-sm text-soft">Now</span><b className="num block text-2xl">{i.current}</b></p></div>
        <p className="mt-3">{i.summary}</p><p className="mt-2 text-sm text-soft">Lowest {i.min}, highest {i.max} {i.unit}. Slope {i.slope > 0 && '+'}{i.slope} per hour.</p>{i.concern && <p className="mt-2 font-semibold text-warnink">Suggested: clinical review of this parameter.</p>}</>}</Panel> })}</div></>}</Load></div>
}

