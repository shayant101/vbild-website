'use client'

import { motion } from 'framer-motion'
import TiltCard from '@/components/TiltCard'

const ROWS = [
  { k: 'Food cost', plan: 30, now: 33, tone: 'warn', note: '3 pts over plan — chicken thigh price up' },
  { k: 'Labor', plan: 28, now: 27, tone: 'ok', note: 'On plan' },
  { k: 'Prime cost', plan: 58, now: 60, tone: 'warn', note: 'Reprice 2 items to recover' },
]

/** Illustrative weekly brief — what "after day one" looks like. Sample numbers, labelled as such. */
export default function AfterBrief() {
  return (
    <TiltCard className="az-brief">
      <div className="az-brief-head"><span><span className="pulse-dot" /> Weekly brief · week 6</span><em>sample</em></div>
      {ROWS.map((r, i) => (
        <div key={r.k} className="az-brief-row">
          <div className="az-brief-top"><b>{r.k}</b><span className={r.tone}>{r.now}% <small>plan {r.plan}%</small></span></div>
          <div className="az-bar"><i style={{ left: `${r.plan}%` }} /><motion.div className={r.tone} initial={{ width: 0 }} whileInView={{ width: `${r.now}%` }} viewport={{ once: true }} transition={{ duration: 1, delay: 0.2 + i * 0.15, ease: [0.22, 1, 0.36, 1] }} /></div>
          <small>{r.note}</small>
        </div>
      ))}
      <div className="az-brief-foot">
        <motion.div initial={{ opacity: 0, y: 8 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: 0.9 }}>★ 4.6 · 3 new reviews · 1 mentions wait time</motion.div>
        <motion.div initial={{ opacity: 0, y: 8 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: 1.1 }}>→ This week: reprice the bowl, add a Friday prep shift</motion.div>
      </div>
    </TiltCard>
  )
}
