'use client'

import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import TiltCard from '@/components/TiltCard'
import { buildPlan, CONCEPTS, type Concept } from '@/lib/atlas/plan'

/** Pick a concept, watch the POS profile change. Uses the same rules as the planner. */
export default function PosExplorer() {
  const [c, setC] = useState<Concept>('truck')
  const pos = useMemo(() => buildPlan({ concept: c, state: 'CA', alcohol: c === 'bar' ? 'full' : 'none', timeline: '6to12', stage: 'searching', channels: c === 'truck' ? ['takeout'] : c === 'ghost' ? ['delivery'] : ['dinein', 'takeout'], budget: '150to400', employees: c !== 'truck' }).pos, [c])
  const label = CONCEPTS.find((x) => x.id === c)!.label
  return (
    <div className="az-pos">
      <div className="az-tabs" role="tablist">
        {CONCEPTS.map((x) => <button key={x.id} role="tab" aria-selected={c === x.id} className={c === x.id ? 'on' : ''} onClick={() => setC(x.id)}>{x.label}</button>)}
      </div>
      <TiltCard className="az-pos-card">
        <div className="az-pos-head"><span className="pulse-dot" />POS profile · {label}</div>
        <AnimatePresence mode="wait">
          <motion.div key={c} className="az-pos-cols" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.28 }}>
            <div className="az-col ok"><h4>Must have</h4><ul>{pos.mustHave.map((m, i) => <motion.li key={m} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.05 * i }}>{m}</motion.li>)}</ul></div>
            <div className="az-col skip"><h4>Don’t pay for</h4><ul>{pos.skip.map((m, i) => <motion.li key={m} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 + 0.05 * i }}>{m}</motion.li>)}</ul>
              {pos.niceToHave.length > 0 && <><h4 className="nice">Nice to have</h4><ul className="nice">{pos.niceToHave.slice(0, 3).map((m) => <li key={m}>{m}</li>)}</ul></>}
            </div>
            <div className="az-col warn"><h4>Watch out for</h4><ul>{pos.watchOut.map((m, i) => <motion.li key={m} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.25 + 0.05 * i }}>{m}</motion.li>)}</ul></div>
          </motion.div>
        </AnimatePresence>
      </TiltCard>
    </div>
  )
}
