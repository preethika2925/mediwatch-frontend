// The chart library is large, so it loads only when a graph is shown. The placeholder keeps the page from jumping.
import { Suspense, lazy } from 'react'
const load = (name, height) => {
  const C = lazy(() => import('./Charts').then(m => ({ default: m[name] })))
  return p => <Suspense fallback={<div role="status" className={height}><span className="sr-only">Loading graph</span></div>}><C {...p} /></Suspense>
}
export const Graphs = load('Graphs', 'h-96'), MiniLine = load('MiniLine', 'h-44'), DayBars = load('DayBars', 'h-56')
