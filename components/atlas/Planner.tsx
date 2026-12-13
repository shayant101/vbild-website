'use client'

import { useMemo, useState } from 'react'
import { buildPlan, CONCEPTS, STATES, type Answers, type Channel } from '@/lib/atlas/plan'
import EarlyAccess from './EarlyAccess'

const STEPS = ['concept', 'where', 'alcohol', 'channels', 'timing', 'money'] as const
type Key = (typeof STEPS)[number]

function Opt({ on, onClick, title, sub }: { on: boolean; onClick: () => void; title: string; sub?: string }) {
  return <button type="button" className={`at-opt${on ? ' on' : ''}`} onClick={onClick}><b>{title}</b>{sub && <small>{sub}</small>}</button>
}

export default function Planner() {
  const [i, setI] = useState(0)
  const [done, setDone] = useState(false)
  const [a, setA] = useState<Answers>({ concept: 'counter', state: 'CA', alcohol: 'none', timeline: '6to12', stage: 'searching', channels: ['dinein', 'takeout'], budget: '150to400', employees: true })
  const [touched, setTouched] = useState<Partial<Record<Key, boolean>>>({})
  const plan = useMemo(() => buildPlan(a), [a])
  const set = (patch: Partial<Answers>, k: Key) => { setA((x) => ({ ...x, ...patch })); setTouched((t) => ({ ...t, [k]: true })) }
  const toggle = (c: Channel) => set({ channels: a.channels.includes(c) ? a.channels.filter((x) => x !== c) : [...a.channels, c] }, 'channels')
  const key = STEPS[i]
  const next = () => (i < STEPS.length - 1 ? setI(i + 1) : setDone(true))

  if (done) {
    return (
      <div className="at-result">
        <div className="at-result-head">
          <div>
            <span className="at-eyebrow">Your plan</span>
            <h1>{plan.headline}</h1>
            <p className="at-sub">{plan.counts.steps} steps · {plan.counts.critical} on the critical path · lead times are typical ranges and vary by city.</p>
          </div>
          <div className="at-result-actions">
            <button className="at-link" onClick={() => { setDone(false); setI(0) }}>← Edit answers</button>
            <button className="at-btn at-btn-ghost" onClick={() => window.print()}>Print / save PDF</button>
          </div>
        </div>

        {plan.warnings.length > 0 && (
          <div className="at-warns">{plan.warnings.map((w, k) => <div key={k} className={`at-warn ${w.level}`}>{w.text}</div>)}</div>
        )}

        <div className="at-result-grid">
          <div className="at-timeline">
            {plan.phases.map((p, pi) => (
              <div key={p.key} className="at-phase">
                <div className="at-phase-head"><span className="at-phase-n">{String(pi + 1).padStart(2, '0')}</span><div><h2>{p.title}</h2><small>{p.when}</small></div></div>
                <ul>
                  {p.steps.map((s) => (
                    <li key={s.title} className={s.critical ? 'crit' : ''}>
                      <div className="at-step-top"><b>{s.title}</b>{s.critical && <i>critical path</i>}{s.lead && <em>{s.lead}</em>}</div>
                      <p>{s.detail}</p>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <aside className="at-side">
            <div className="at-card">
              <h3>Your POS profile</h3>
              <h4>Must have</h4><ul className="ok">{plan.pos.mustHave.map((x) => <li key={x}>{x}</li>)}</ul>
              {plan.pos.niceToHave.length > 0 && <><h4>Nice to have</h4><ul>{plan.pos.niceToHave.map((x) => <li key={x}>{x}</li>)}</ul></>}
              {plan.pos.skip.length > 0 && <><h4>Don’t pay for</h4><ul className="skip">{plan.pos.skip.map((x) => <li key={x}>{x}</li>)}</ul></>}
              <h4>Watch out for</h4><ul className="warn">{plan.pos.watchOut.map((x) => <li key={x}>{x}</li>)}</ul>
            </div>
            <div className="at-card">
              <h3>Tax & registration checklist</h3>
              <ul className="at-tax">{plan.tax.map((t) => <li key={t.title}><b>{t.title}</b><span>{t.detail}</span></li>)}</ul>
              <p className="at-fine-sm">Guidance, not tax advice. Confirm details with your accountant and the agency named.</p>
            </div>
            <div className="at-card at-card-accent">
              <h3>Save this plan and get help</h3>
              <p>We’ll email it to you and walk through it with you personally — free while we’re in early access.</p>
              <EarlyAccess source="plan" plan={{ answers: a, counts: plan.counts }} compact />
            </div>
          </aside>
        </div>
      </div>
    )
  }

  return (
    <div className="at-wizard">
      <div className="at-progress"><i style={{ width: `${((i + 1) / STEPS.length) * 100}%` }} /></div>
      <div className="at-q-count">Question {i + 1} of {STEPS.length}</div>

      {key === 'concept' && (
        <><h1>What are you opening?</h1>
          <div className="at-opts">{CONCEPTS.map((c) => <Opt key={c.id} on={a.concept === c.id} onClick={() => { set({ concept: c.id, channels: c.id === 'truck' ? ['takeout'] : c.id === 'ghost' ? ['delivery'] : a.channels }, 'concept') }} title={c.label} sub={c.sub} />)}</div></>
      )}

      {key === 'where' && (
        <><h1>Where, and how far along are you?</h1>
          <label className="at-label">State</label>
          <select className="at-select" value={a.state} onChange={(e) => set({ state: e.target.value }, 'where')}>{STATES.map((s) => <option key={s}>{s}</option>)}</select>
          <label className="at-label">Stage</label>
          <div className="at-opts two">
            <Opt on={a.stage === 'idea'} onClick={() => set({ stage: 'idea' }, 'where')} title="Just the idea" />
            <Opt on={a.stage === 'searching'} onClick={() => set({ stage: 'searching' }, 'where')} title="Looking at locations" />
            <Opt on={a.stage === 'lease'} onClick={() => set({ stage: 'lease' }, 'where')} title="Lease signed" />
            <Opt on={a.stage === 'buildout'} onClick={() => set({ stage: 'buildout' }, 'where')} title="Building out" />
          </div></>
      )}

      {key === 'alcohol' && (
        <><h1>Will you serve alcohol?</h1>
          <div className="at-opts">
            <Opt on={a.alcohol === 'none'} onClick={() => set({ alcohol: 'none' }, 'alcohol')} title="No alcohol" />
            <Opt on={a.alcohol === 'beer_wine'} onClick={() => set({ alcohol: 'beer_wine' }, 'alcohol')} title="Beer & wine" />
            <Opt on={a.alcohol === 'full'} onClick={() => set({ alcohol: 'full' }, 'alcohol')} title="Full bar" sub="Spirits and cocktails" />
          </div></>
      )}

      {key === 'channels' && (
        <><h1>How will people buy from you?</h1><p className="at-sub">Pick all that apply.</p>
          <div className="at-opts two">
            {(['dinein', 'takeout', 'delivery', 'catering'] as Channel[]).map((c) => (
              <Opt key={c} on={a.channels.includes(c)} onClick={() => toggle(c)} title={{ dinein: 'Dine-in', takeout: 'Takeout / pickup', delivery: 'Delivery', catering: 'Catering' }[c]} />
            ))}
          </div>
          <label className="at-label">Staff</label>
          <div className="at-opts two">
            <Opt on={a.employees} onClick={() => set({ employees: true }, 'channels')} title="I’ll hire employees" />
            <Opt on={!a.employees} onClick={() => set({ employees: false }, 'channels')} title="Just me / family" />
          </div></>
      )}

      {key === 'timing' && (
        <><h1>When do you want to open?</h1>
          <div className="at-opts two">
            <Opt on={a.timeline === 'lt3'} onClick={() => set({ timeline: 'lt3' }, 'timing')} title="Within 3 months" />
            <Opt on={a.timeline === '3to6'} onClick={() => set({ timeline: '3to6' }, 'timing')} title="3–6 months" />
            <Opt on={a.timeline === '6to12'} onClick={() => set({ timeline: '6to12' }, 'timing')} title="6–12 months" />
            <Opt on={a.timeline === 'gt12'} onClick={() => set({ timeline: 'gt12' }, 'timing')} title="12+ months" />
          </div></>
      )}

      {key === 'money' && (
        <><h1>What’s your budget to open?</h1><p className="at-sub">Rough is fine. It only changes the warnings and funding steps.</p>
          <div className="at-opts two">
            <Opt on={a.budget === 'lt150'} onClick={() => set({ budget: 'lt150' }, 'money')} title="Under $150K" />
            <Opt on={a.budget === '150to400'} onClick={() => set({ budget: '150to400' }, 'money')} title="$150K – $400K" />
            <Opt on={a.budget === 'gt400'} onClick={() => set({ budget: 'gt400' }, 'money')} title="Over $400K" />
            <Opt on={a.budget === 'unsure'} onClick={() => set({ budget: 'unsure' }, 'money')} title="Not sure yet" />
          </div></>
      )}

      <div className="at-wiz-nav">
        <button className="at-link" disabled={i === 0} onClick={() => setI(Math.max(0, i - 1))}>← Back</button>
        <button className="at-btn" onClick={next} disabled={key === 'channels' && a.channels.length === 0}>{i === STEPS.length - 1 ? 'Build my plan' : 'Next →'}</button>
      </div>
      {!touched[key] && <p className="at-micro" style={{ textAlign: 'right' }}>A common choice is pre-selected — change it if it’s not you.</p>}
    </div>
  )
}
