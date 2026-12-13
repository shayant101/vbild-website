'use client'

import { useCallback, useMemo, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { AnimatePresence, motion } from 'framer-motion'
import { buildPlan, CONCEPTS, STATES, type Answers, type Channel, type Concept } from '@/lib/atlas/plan'
import PlanTheater from './PlanTheater'
import EarlyAccess from './EarlyAccess'

const STEPS = ['concept', 'where', 'alcohol', 'channels', 'timing', 'money'] as const
type Key = (typeof STEPS)[number]
const ease = [0.22, 1, 0.36, 1] as const

function Opt({ on, onClick, title, sub }: { on: boolean; onClick: () => void; title: string; sub?: string }) {
  return <button type="button" className={`az-opt${on ? ' on' : ''}`} onClick={onClick}><b>{title}</b>{sub && <small>{sub}</small>}</button>
}

export default function Planner() {
  const sp = useSearchParams()
  const qc = sp.get('concept') as Concept | null
  const qs = sp.get('state')
  const preset = Boolean(qc && CONCEPTS.some((c) => c.id === qc))
  const [i, setI] = useState(preset ? 1 : 0)
  const [phase, setPhase] = useState<'ask' | 'think' | 'done'>('ask')
  const [a, setA] = useState<Answers>({
    concept: preset ? qc! : 'counter', state: qs && STATES.includes(qs) ? qs : 'CA', alcohol: 'none', timeline: '6to12', stage: 'searching',
    channels: qc === 'truck' ? ['takeout'] : qc === 'ghost' ? ['delivery'] : ['dinein', 'takeout'], budget: '150to400', employees: true,
  })
  const plan = useMemo(() => buildPlan(a), [a])
  const set = (patch: Partial<Answers>) => setA((x) => ({ ...x, ...patch }))
  const toggle = (c: Channel) => set({ channels: a.channels.includes(c) ? a.channels.filter((x) => x !== c) : [...a.channels, c] })
  const key: Key = STEPS[i]
  const next = () => (i < STEPS.length - 1 ? setI(i + 1) : setPhase('think'))
  const onDone = useCallback(() => { setPhase('done'); window.scrollTo({ top: 0 }) }, [])

  if (phase === 'think') return <PlanTheater answers={a} onDone={onDone} />

  if (phase === 'done') {
    return (
      <div className="az-result">
        <motion.div className="az-result-head" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease }}>
          <div>
            <span className="section-label">Your opening plan</span>
            <h1>{plan.headline.replace('Your opening plan: ', '')}</h1>
            <p className="az-meta"><b>{plan.counts.steps}</b> steps · <b className="crit">{plan.counts.critical}</b> on the critical path · lead times are typical ranges and vary by city</p>
          </div>
          <div className="az-result-actions">
            <button className="btn-ghost" onClick={() => { setPhase('ask'); setI(0) }}>← Edit answers</button>
            <button className="btn-ghost" onClick={() => window.print()}>Print / PDF</button>
          </div>
        </motion.div>

        {plan.warnings.length > 0 && (
          <div className="az-warns">{plan.warnings.map((w, k) => <motion.div key={k} className={`az-warn ${w.level}`} initial={{ opacity: 0, x: -14 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.25 + k * 0.12, duration: 0.5, ease }}>{w.level === 'red' ? '✗' : '!'} {w.text}</motion.div>)}</div>
        )}

        <div className="az-result-grid">
          <div className="az-timeline">
            {plan.phases.map((p, pi) => (
              <motion.div key={p.key} className="az-phase" initial={{ opacity: 0, y: 26 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-40px' }} transition={{ duration: 0.6, ease, delay: pi < 2 ? 0.4 + pi * 0.12 : 0 }}>
                <div className="az-rail"><span>{String(pi + 1).padStart(2, '0')}</span><i /></div>
                <div className="az-phase-body">
                  <div className="az-phase-head"><h2>{p.title}</h2><small>{p.when}</small></div>
                  <ul>
                    {p.steps.map((s) => (
                      <li key={s.title} className={s.critical ? 'crit' : ''}>
                        <div className="az-step-top"><b>{s.title}</b>{s.critical && <i>critical path</i>}{s.lead && <em>{s.lead}</em>}</div>
                        <p>{s.detail}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              </motion.div>
            ))}
          </div>
          <motion.aside className="az-side" initial={{ opacity: 0, y: 26 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease, delay: 0.5 }}>
            <div className="az-card">
              <h3>Your POS profile</h3>
              <h4>Must have</h4><ul className="ok">{plan.pos.mustHave.map((x) => <li key={x}>{x}</li>)}</ul>
              {plan.pos.niceToHave.length > 0 && <><h4>Nice to have</h4><ul className="nice">{plan.pos.niceToHave.map((x) => <li key={x}>{x}</li>)}</ul></>}
              {plan.pos.skip.length > 0 && <><h4>Don’t pay for</h4><ul className="skip">{plan.pos.skip.map((x) => <li key={x}>{x}</li>)}</ul></>}
              <h4>Watch out for</h4><ul className="warn">{plan.pos.watchOut.map((x) => <li key={x}>{x}</li>)}</ul>
            </div>
            <div className="az-card">
              <h3>Tax &amp; registration checklist</h3>
              <ul className="az-tax">{plan.tax.map((t) => <li key={t.title}><b>{t.title}</b><span>{t.detail}</span></li>)}</ul>
              <p className="az-fine">Guidance, not tax advice. Confirm with your accountant and the agency named.</p>
            </div>
            <div className="az-card az-card-accent">
              <h3>Save this plan and get help</h3>
              <p>We’ll email it to you and walk through it with you personally — free during early access.</p>
              <EarlyAccess source="plan" plan={{ answers: a, counts: plan.counts }} compact />
            </div>
          </motion.aside>
        </div>
      </div>
    )
  }

  return (
    <div className="az-wizard">
      <div className="az-progress"><motion.i animate={{ width: `${((i + 1) / STEPS.length) * 100}%` }} transition={{ duration: 0.4, ease }} /></div>
      <div className="az-q-count">Question {i + 1} of {STEPS.length}</div>
      <AnimatePresence mode="wait">
        <motion.div key={key} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.28, ease }}>
          {key === 'concept' && (
            <><h1>What are you <span className="grad-text">opening?</span></h1>
              <div className="az-opts">{CONCEPTS.map((c) => <Opt key={c.id} on={a.concept === c.id} onClick={() => set({ concept: c.id, channels: c.id === 'truck' ? ['takeout'] : c.id === 'ghost' ? ['delivery'] : a.channels })} title={c.label} sub={c.sub} />)}</div></>
          )}
          {key === 'where' && (
            <><h1>Where, and <span className="grad-text">how far along?</span></h1>
              <label className="az-label">State</label>
              <select className="az-select" value={a.state} onChange={(e) => set({ state: e.target.value })}>{STATES.map((s) => <option key={s}>{s}</option>)}</select>
              <label className="az-label">Stage</label>
              <div className="az-opts">
                <Opt on={a.stage === 'idea'} onClick={() => set({ stage: 'idea' })} title="Just the idea" />
                <Opt on={a.stage === 'searching'} onClick={() => set({ stage: 'searching' })} title="Looking at locations" />
                <Opt on={a.stage === 'lease'} onClick={() => set({ stage: 'lease' })} title="Lease signed" />
                <Opt on={a.stage === 'buildout'} onClick={() => set({ stage: 'buildout' })} title="Building out" />
              </div></>
          )}
          {key === 'alcohol' && (
            <><h1>Will you serve <span className="grad-text">alcohol?</span></h1>
              <div className="az-opts three">
                <Opt on={a.alcohol === 'none'} onClick={() => set({ alcohol: 'none' })} title="No alcohol" />
                <Opt on={a.alcohol === 'beer_wine'} onClick={() => set({ alcohol: 'beer_wine' })} title="Beer & wine" />
                <Opt on={a.alcohol === 'full'} onClick={() => set({ alcohol: 'full' })} title="Full bar" sub="Spirits and cocktails" />
              </div></>
          )}
          {key === 'channels' && (
            <><h1>How will people <span className="grad-text">buy from you?</span></h1><p className="az-sub">Pick all that apply.</p>
              <div className="az-opts">
                {(['dinein', 'takeout', 'delivery', 'catering'] as Channel[]).map((c) => <Opt key={c} on={a.channels.includes(c)} onClick={() => toggle(c)} title={{ dinein: 'Dine-in', takeout: 'Takeout / pickup', delivery: 'Delivery', catering: 'Catering' }[c]} />)}
              </div>
              <label className="az-label">Staff</label>
              <div className="az-opts">
                <Opt on={a.employees} onClick={() => set({ employees: true })} title="I’ll hire employees" />
                <Opt on={!a.employees} onClick={() => set({ employees: false })} title="Just me / family" />
              </div></>
          )}
          {key === 'timing' && (
            <><h1>When do you want <span className="grad-text">to open?</span></h1>
              <div className="az-opts">
                <Opt on={a.timeline === 'lt3'} onClick={() => set({ timeline: 'lt3' })} title="Within 3 months" />
                <Opt on={a.timeline === '3to6'} onClick={() => set({ timeline: '3to6' })} title="3–6 months" />
                <Opt on={a.timeline === '6to12'} onClick={() => set({ timeline: '6to12' })} title="6–12 months" />
                <Opt on={a.timeline === 'gt12'} onClick={() => set({ timeline: 'gt12' })} title="12+ months" />
              </div></>
          )}
          {key === 'money' && (
            <><h1>What’s your budget <span className="grad-text">to open?</span></h1><p className="az-sub">Rough is fine. It only changes the warnings and funding steps.</p>
              <div className="az-opts">
                <Opt on={a.budget === 'lt150'} onClick={() => set({ budget: 'lt150' })} title="Under $150K" />
                <Opt on={a.budget === '150to400'} onClick={() => set({ budget: '150to400' })} title="$150K – $400K" />
                <Opt on={a.budget === 'gt400'} onClick={() => set({ budget: 'gt400' })} title="Over $400K" />
                <Opt on={a.budget === 'unsure'} onClick={() => set({ budget: 'unsure' })} title="Not sure yet" />
              </div></>
          )}
        </motion.div>
      </AnimatePresence>
      <div className="az-wiz-nav">
        <button className="btn-ghost" disabled={i === 0} onClick={() => setI(Math.max(0, i - 1))}>← Back</button>
        <button className="btn-primary" onClick={next} disabled={key === 'channels' && a.channels.length === 0}>{i === STEPS.length - 1 ? 'Build my plan →' : 'Next →'}</button>
      </div>
    </div>
  )
}
