'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Mark } from '@/components/Logo'
import { buildPlan, CONCEPTS, type Answers } from '@/lib/atlas/plan'

/**
 * The "engine is working" sequence for the opening planner — the Scan theater,
 * repurposed. Everything shown comes from the real plan built for these answers.
 * `inline` renders it in the page (homepage demo); `loop` cycles example restaurants.
 */
const STAGES = [
  { id: 'locate', label: 'Locating your state rules', ms: 1900 },
  { id: 'concept', label: 'Reading your concept', ms: 1900 },
  { id: 'filings', label: 'Pulling registrations & permits', ms: 2400 },
  { id: 'lead', label: 'Measuring lead times', ms: 1900 },
  { id: 'mistakes', label: 'Checking costly mistakes', ms: 2400 },
  { id: 'sequence', label: 'Sequencing every step', ms: 2600 },
  { id: 'pos', label: 'Profiling your POS', ms: 2000 },
  { id: 'write', label: 'Writing your plan', ms: 2000 },
]
const TOTAL = STAGES.reduce((a, s) => a + s.ms, 0)

export const EXAMPLES: Answers[] = [
  { concept: 'counter', state: 'CA', alcohol: 'none', timeline: '6to12', stage: 'searching', channels: ['dinein', 'takeout', 'delivery'], budget: '150to400', employees: true },
  { concept: 'truck', state: 'TX', alcohol: 'none', timeline: 'lt3', stage: 'idea', channels: ['takeout', 'catering'], budget: 'lt150', employees: false },
  { concept: 'full', state: 'NY', alcohol: 'full', timeline: '3to6', stage: 'lease', channels: ['dinein'], budget: 'gt400', employees: true },
  { concept: 'cafe', state: 'FL', alcohol: 'beer_wine', timeline: '6to12', stage: 'searching', channels: ['dinein', 'takeout'], budget: '150to400', employees: true },
]

const MISTAKES = ['"signed the lease before checking zoning"', '"3-year POS contract we can’t leave"', '"built the kitchen before plan review"', '"liquor license took five months"', '"ran out of cash two weeks before opening"']

export default function PlanTheater({ answers, onDone, inline = false, loop = false }: { answers?: Answers; onDone?: () => void; inline?: boolean; loop?: boolean }) {
  const [round, setRound] = useState(0)
  const a = answers ?? EXAMPLES[round % EXAMPLES.length]
  const plan = useMemo(() => buildPlan(a), [a])
  const [elapsed, setElapsed] = useState(0)
  const startRef = useRef(Date.now())
  const doneRef = useRef(false)
  const [visible, setVisible] = useState(!inline)
  const rootRef = useRef<HTMLDivElement>(null)
  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const total = reduced && !inline ? 1500 : TOTAL

  // inline version only runs while on screen
  useEffect(() => {
    if (!inline || !rootRef.current) return
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.25 })
    io.observe(rootRef.current)
    return () => io.disconnect()
  }, [inline])

  useEffect(() => {
    if (!visible) return
    startRef.current = Date.now() - elapsed
    const t = setInterval(() => setElapsed(Date.now() - startRef.current), 100)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, round])

  useEffect(() => {
    if (elapsed < total + (loop ? 2200 : 0)) return
    if (loop) { setElapsed(0); startRef.current = Date.now(); setRound((r) => r + 1); return }
    if (!doneRef.current) { doneRef.current = true; onDone?.() }
  }, [elapsed, total, loop, onDone])

  const stageIdx = useMemo(() => {
    let acc = 0
    const scale = total / TOTAL
    for (let i = 0; i < STAGES.length; i++) { acc += STAGES[i].ms * scale; if (elapsed < acc) return i }
    return STAGES.length - 1
  }, [elapsed, total])

  const concept = CONCEPTS.find((c) => c.id === a.concept)!
  const steps = plan.phases.flatMap((p) => p.steps)
  const longest = steps.filter((s) => s.critical && s.lead).map((s) => `${s.title} · ${s.lead}`)[0] ?? 'Health department plan review · 4–12 weeks'
  const beforeSeq = STAGES.slice(0, 5).reduce((x, s) => x + s.ms, 0)
  const lit = stageIdx < 5 ? 0 : stageIdx === 5 ? Math.min(steps.length, Math.round(((elapsed - beforeSeq) / STAGES[5].ms) * steps.length)) : steps.length
  const pct = Math.min(elapsed >= total ? 100 : 99, Math.round((elapsed / total) * 100))

  const lines: Record<number, string[]> = {
    0: [`→ State: ${a.state}`, '✓ Agencies and filing order loaded'],
    1: [`→ Concept: ${concept.label}`, `✓ ${a.channels.length} sales channel${a.channels.length === 1 ? '' : 's'} · alcohol: ${a.alcohol.replace('_', ' & ')}`],
    2: plan.tax.slice(0, 3).map((t) => `✓ ${t.title}`),
    3: [`! Longest lead: ${longest}`],
    4: plan.warnings.slice(0, 2).map((w) => `${w.level === 'red' ? '✗' : '!'} ${w.text.slice(0, 92)}…`),
    5: [`✓ ${plan.counts.steps} steps sequenced · ${plan.counts.critical} on the critical path`],
    6: plan.pos.mustHave.slice(0, 2).map((m) => `✓ Must have: ${m}`).concat(plan.pos.skip[0] ? [`→ Skip: ${plan.pos.skip[0]}`] : []),
    7: ['→ Drafting your opening plan', '✓ Ready'],
  }
  const log = Object.entries(lines).filter(([k]) => Number(k) <= stageIdx).flatMap(([, v]) => v)

  return (
    <div ref={rootRef} className={`th${inline ? ' th-inline' : ''}`} role={inline ? undefined : 'status'} aria-live={inline ? undefined : 'polite'} aria-hidden={inline || undefined}>
      <div className="th-card">
        <aside className="th-stages">
          <div className="th-brand"><Mark size={22} /> Vbild <span>Plan</span></div>
          {STAGES.map((s, i) => (
            <div key={s.id} className={`th-stage${i < stageIdx || pct === 100 ? ' done' : i === stageIdx ? ' on' : ''}`}><i>{i < stageIdx || pct === 100 ? '✓' : ''}</i><span>{s.label}</span></div>
          ))}
          <div className="th-elapsed">{concept.label} · {a.state}</div>
        </aside>

        <main className="th-stage-view" key={`${round}-${stageIdx}`}>
          {stageIdx === 0 && <div className="th-vis th-radar"><div className="th-sweep" />{[0, 1, 2].map((i) => <i key={i} className="th-ring" style={{ animationDelay: `${i * 0.6}s` }} />)}<b className="th-pin" /></div>}
          {stageIdx === 1 && <div className="th-vis th-profile"><div className="th-pcard"><div className="th-plan-title">{concept.label}</div><div className="th-pline w90" /><div className="th-pline w60" /><div className="th-chips"><span>{a.state}</span><span>{a.alcohol === 'none' ? 'no alcohol' : a.alcohol === 'full' ? 'full bar' : 'beer & wine'}</span>{a.channels.map((c) => <span key={c}>{c === 'dinein' ? 'dine-in' : c}</span>)}<span>{a.employees ? 'hiring' : 'owner-run'}</span></div></div></div>}
          {stageIdx === 2 && <div className="th-vis th-crawl"><div className="th-term">{['IRS · EIN · same day', `${a.state} Secretary of State · LLC`, NO_TAX.has(a.state) ? 'state sales tax · none' : `${a.state} · sales tax permit`, 'city · business license', a.concept === 'truck' ? 'county · mobile food permit' : 'county · health plan review', a.concept === 'truck' ? 'commissary agreement' : 'city · building permits', 'fire marshal · inspection', a.alcohol !== 'none' ? `${a.state} · alcohol license` : 'food manager certification', a.employees ? `${a.state} · payroll registration` : 'insurance · general liability'].map((l, i) => <div key={l} style={{ animationDelay: `${i * 0.22}s` }}>{l}</div>)}</div></div>}
          {stageIdx === 3 && <div className="th-vis th-gauge"><div className="th-dial"><div className="th-needle" /></div><div className="th-gauge-lbl">longest lead time</div></div>}
          {stageIdx === 4 && <div className="th-vis th-reviews">{MISTAKES.map((t, i) => <div key={t} className="th-bubble" style={{ animationDelay: `${i * 0.4}s` }}>{t}</div>)}</div>}
          {stageIdx === 5 && <div className="th-vis th-checks">{steps.slice(0, 30).map((s, i) => <div key={s.title} className={`th-check${i < lit ? ` lit ${s.critical ? 'high' : 'good'}` : ''}`} title={s.title}><i />{s.title}</div>)}</div>}
          {stageIdx === 6 && <div className="th-vis th-match">{plan.pos.mustHave.slice(0, 6).map((t, i) => <div key={t} className="th-tile" style={{ animationDelay: `${i * 0.2}s` }}>{t}</div>)}</div>}
          {stageIdx === 7 && <div className="th-vis th-write"><div className="th-doc">{plan.phases.slice(0, 7).map((p, i) => <div key={p.key} className="th-docline" style={{ animationDelay: `${i * 0.22}s` }}><b>{p.title}</b><span /></div>)}</div><i className="th-caret" /></div>}
          <div className="th-caption">{pct === 100 ? `${plan.counts.steps} steps · ${plan.counts.critical} on the critical path` : `${STAGES[stageIdx].label}…`}</div>
        </main>

        <div className="th-log">{log.slice(-5).map((l, i) => <div key={`${round}-${l}-${i}`} className={l.startsWith('✗') ? 'bad' : l.startsWith('!') ? 'warn' : l.startsWith('✓') ? 'ok' : ''}>{l}</div>)}</div>
        <div className="th-progress"><div style={{ width: `${pct}%` }} /></div>
        <div className="th-foot"><span>{pct}%</span><span>{pct === 100 ? 'Plan ready' : 'Engine running'}</span></div>
      </div>
    </div>
  )
}

const NO_TAX = new Set(['AK', 'DE', 'MT', 'NH', 'OR'])
