'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import type { Agent, Office } from '@/lib/office/roster'
import { ROLE_LABEL } from '@/lib/office/roster'
import type { Mission, OfficeEvent, Task } from '@/lib/office/engine'
import { GOAL_MAX, NOTE_MAX } from '@/lib/office/engine'
import { KIND_LABEL } from '@/lib/office/playbooks'
import type { Snapshot } from '@/lib/office/service'
import type { Signal } from '@/lib/office/signals'
import Peep from './Peep'
import FrontDesk, { type DeskView } from './FrontDesk'

type State = 'working' | 'needs-you' | 'in-check' | 'next' | 'idle'
type Desk = { state: State; task?: Task; line: string; progress?: number }
type Walk = { id: number; from: string; to: string; agentId: string }
type Tab = 'floor' | 'work' | 'you' | 'desk' | 'more'

const SCREEN: Record<Agent['screen'], string> = { code: '</>', chart: '▂▅▇', doc: '≡', money: '$', inbox: '✉', board: '▦', check: '✓', phone: '☎' }
const RISK_LABEL = { green: 'Green', amber: 'Needs your OK', red: 'Red · money' } as const
const STATUS_LABEL: Record<Task['status'], string> = { queued: 'Waiting its turn', working: 'Working', review: 'Being checked', approval: 'Needs you', done: 'Done', cancelled: 'Stopped' }
const YOU_LOOK = { skin: '#e0ac69', hair: '#111827', style: 0 as const, shirt: '#f8fafc' }
const clock = (t: number) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
const ago = (t: number, now: number) => { const s = Math.max(0, Math.round((now - t) / 1000)); return s < 45 ? 'just now' : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) }

export default function OfficeClient({ offices, office, staff, initial, signals, loadError }: { offices: Office[]; office: Office; staff: Agent[]; initial: Snapshot | null; signals: Signal[]; loadError: string }) {
  const [snap, setSnap] = useState<Snapshot | null>(initial)
  const [skew, setSkew] = useState(0)                 // server clock minus this device's clock
  const [nowTick, setNowTick] = useState(() => initial?.now ?? 0)
  const [err, setErr] = useState(loadError)
  const [busy, setBusy] = useState('')
  const [goal, setGoal] = useState('')
  const [openAgent, setOpenAgent] = useState<string | null>(null)
  const [packet, setPacket] = useState<string | null>(null)
  const [sendBack, setSendBack] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [direct, setDirect] = useState('')
  const [bubbles, setBubbles] = useState<Record<string, { text: string; until: number }>>({})
  const [walks, setWalks] = useState<Walk[]>([])
  const [away, setAway] = useState<Record<string, number>>({})
  const [copied, setCopied] = useState(false)
  const [explain, setExplain] = useState(false)
  const [fd, setFd] = useState<DeskView | null>(null)
  const [tab, setTab] = useState<Tab>('floor')
  const [compose, setCompose] = useState(false)
  const goalRef = useRef<HTMLInputElement | null>(null)
  const seen = useRef<number>(initial?.events.at(-1)?.id ?? 0)
  const pods = useRef<Record<string, HTMLElement | null>>({})
  const floor = useRef<HTMLDivElement | null>(null)
  const walkSeq = useRef(0)

  const byId = useMemo(() => Object.fromEntries(staff.map((a) => [a.id, a])), [staff])
  const nameOf = useCallback((id?: string) => (id === 'you' ? 'You' : (id && byId[id]?.name) || 'Team'), [byId])

  const take = useCallback((s: Snapshot) => {
    setSkew(s.now - Date.now()); setNowTick(s.now)
    const fresh = s.events.filter((e) => (e.id ?? 0) > seen.current)
    if (fresh.length) {
      seen.current = fresh.at(-1)!.id ?? seen.current
      const until = Date.now() + 6500
      setBubbles((b) => { const n = { ...b }; for (const e of fresh) if (e.from !== 'you') n[e.from] = { text: e.body, until }; return n })
      const moves = fresh.filter((e) => e.to && e.from !== e.to && (e.kind === 'handoff' || e.kind === 'review' || e.kind === 'approval')).slice(-3)
      if (moves.length && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) setWalks((w) => [...w, ...moves.map((e) => ({ id: ++walkSeq.current, from: e.from, to: e.to!, agentId: e.from }))].slice(-4))
    }
    setSnap(s)
  }, [])

  const activeIds = useMemo(() => new Set((snap?.missions ?? []).filter((m) => m.status === 'active').map((m) => m.id)), [snap])
  const live = useMemo(() => (snap?.tasks ?? []).filter((t) => activeIds.has(t.missionId)), [snap, activeIds])
  const moving = live.some((t) => t.status === 'working' || t.status === 'review' || t.status === 'queued')

  // Poll: quickly while work is moving, slowly otherwise, never while the tab is hidden.
  useEffect(() => {
    let stop = false; let timer: ReturnType<typeof setTimeout>; let cycle = 0
    const loop = async () => {
      if (stop) return
      if (!document.hidden) {
        try {
          const r = await fetch(`/api/admin/office?office=${office.id}`, { cache: 'no-store' })
          if (r.status === 401) { window.location.href = `/admin/login?next=/admin/office`; return }
          const j = await r.json()
          if (!r.ok) throw new Error(j.error || 'Could not refresh')
          if (!stop) { take(j); setErr((e) => (e === loadError || e.startsWith('Lost contact') ? '' : e)) }
          if (cycle++ % 4 === 0) { // the front desk changes rarely: every fourth round is plenty
            const d = await fetch('/api/admin/office/desk', { cache: 'no-store' })
            if (d.ok && !stop) setFd(await d.json())
          }
        } catch { if (!stop) setErr('Lost contact with the office. Retrying.') }
      }
      timer = setTimeout(loop, moving ? 3000 : 20000)
    }
    timer = setTimeout(loop, moving ? 1200 : 600)
    const wake = () => { if (!document.hidden) { clearTimeout(timer); loop() } }
    document.addEventListener('visibilitychange', wake)
    return () => { stop = true; clearTimeout(timer); document.removeEventListener('visibilitychange', wake) }
  }, [office.id, moving, take, loadError])

  // Smooth progress bars and bubble expiry between polls.
  useEffect(() => {
    const i = setInterval(() => { setNowTick(Date.now() + skew); setBubbles((b) => { const t = Date.now(); const keep = Object.entries(b).filter(([, v]) => v.until > t); return keep.length === Object.keys(b).length ? b : Object.fromEntries(keep) }) }, 500)
    return () => clearInterval(i)
  }, [skew])

  async function post(body: Record<string, unknown>, tag: string) {
    setBusy(tag); setErr('')
    try {
      const r = await fetch('/api/admin/office', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ officeId: office.id, ...body }) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error || 'That did not go through.')
      if (j.snapshot) take(j.snapshot)
      return true
    } catch (e) { setErr(e instanceof Error ? e.message : 'That did not go through.'); return false } finally { setBusy('') }
  }
  async function deskPost(body: Record<string, unknown>, tag: string) {
    setBusy(tag); setErr('')
    try {
      const r = await fetch('/api/admin/office/desk', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error || 'That did not go through.')
      if (j.desk) setFd(j.desk)
      const o = await fetch(`/api/admin/office?office=${office.id}`, { cache: 'no-store' })
      if (o.ok) take(await o.json())
      return j as Record<string, unknown>
    } catch (e) { setErr(e instanceof Error ? e.message : 'That did not go through.'); return null } finally { setBusy('') }
  }
  async function launch(text: string, agentId?: string) {
    const g = text.trim(); if (g.length < 4) { setErr('Describe the goal in a sentence.'); return }
    if (await post({ action: 'mission', goal: g, agentId }, agentId ? 'direct' : 'mission')) { if (agentId) setDirect(''); else { setGoal(''); setCompose(false) } }
  }

  const missionOf = useCallback((t: Task) => snap?.missions.find((m) => m.id === t.missionId), [snap])
  const waiting = live.filter((t) => t.status === 'approval')

  const desk = useCallback((a: Agent): Desk => {
    if (a.role === 'qa') {
      const c = live.filter((t) => t.status === 'review')
      if (c.length) return { state: 'working', task: c[0], line: `Checking: ${c[0].title}`, progress: Math.min(0.95, (nowTick - (c[0].reviewAt ?? nowTick)) / 4500) }
    }
    if (a.role === 'intake') {
      const held = (fd?.inbox ?? []).filter((m) => m.status === 'new' && (!m.officeId || m.officeId === office.id)).length
      if (held) return { state: 'needs-you', line: `${held} message${held === 1 ? '' : 's'} held for you` }
    }
    const mine = live.filter((t) => t.agentId === a.id)
    const w = mine.find((t) => t.status === 'working')
    if (w) return { state: 'working', task: w, line: w.title, progress: Math.max(0.04, Math.min(0.95, (nowTick - (w.startedAt ?? nowTick)) / w.durationMs)) }
    const n = mine.find((t) => t.status === 'approval')
    if (n) return { state: 'needs-you', task: n, line: `Waiting on you: ${n.title}` }
    const r = mine.find((t) => t.status === 'review')
    if (r) return { state: 'in-check', task: r, line: `With Tess: ${r.title}` }
    const q = mine.find((t) => t.status === 'queued')
    if (q) return { state: 'next', task: q, line: `Up next: ${q.title}` }
    if (a.role === 'chief' && activeIds.size) return { state: 'working', line: `Running ${activeIds.size} mission${activeIds.size === 1 ? '' : 's'}` }
    return { state: 'idle', line: 'Free' }
  }, [live, nowTick, activeIds, fd, office.id])

  // Walk a small copy of the agent from one desk to another, then let them sit back down.
  useEffect(() => {
    if (!walks.length) return
    const w = walks[0]
    const a = pods.current[w.from]; const b = pods.current[w.to]; const f = floor.current
    const el = f?.querySelector<HTMLElement>(`[data-walk="${w.id}"]`)
    const done = () => { setAway((x) => { const n = { ...x }; delete n[w.agentId]; return n }); setWalks((x) => x.filter((y) => y.id !== w.id)) }
    if (!a || !b || !f || !el || typeof el.animate !== 'function') { done(); return }
    const fr = f.getBoundingClientRect(); const ar = a.getBoundingClientRect(); const br = b.getBoundingClientRect()
    const p = (r: DOMRect) => ({ x: r.left - fr.left + r.width / 2 - 22, y: r.top - fr.top + 18 })
    const s = p(ar); const e = p(br)
    setAway((x) => ({ ...x, [w.agentId]: w.id }))
    const anim = el.animate([
      { transform: `translate(${s.x}px, ${s.y}px)`, opacity: 0 }, { transform: `translate(${s.x}px, ${s.y}px)`, opacity: 1, offset: 0.08 },
      { transform: `translate(${e.x}px, ${e.y}px)`, opacity: 1, offset: 0.46 }, { transform: `translate(${e.x}px, ${e.y}px)`, opacity: 1, offset: 0.58 },
      { transform: `translate(${s.x}px, ${s.y}px)`, opacity: 1, offset: 0.94 }, { transform: `translate(${s.x}px, ${s.y}px)`, opacity: 0 },
    ], { duration: 3000, easing: 'ease-in-out', fill: 'both' })
    anim.onfinish = done; anim.oncancel = done
    return () => { anim.onfinish = null; anim.oncancel = null; anim.cancel() }
  }, [walks])

  const openTask = packet ? snap?.tasks.find((t) => t.id === packet) : undefined
  const agent = openAgent ? byId[openAgent] : undefined
  const st = snap?.stats
  const lead = staff.filter((a) => a.office === '*')
  const team = staff.filter((a) => a.office !== '*')
  const signalsFor = (id: string) => signals.filter((s) => s.agentId === id)
  const feed = useMemo(() => [...(snap?.events ?? [])].reverse().slice(0, 40), [snap])

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { if (packet) setPacket(null); else if (openAgent) setOpenAgent(null); else setCompose(false) }
      const el = e.target as HTMLElement | null
      if (e.key === '/' && el && !/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) { e.preventDefault(); goalRef.current?.focus() }
    }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [packet, openAgent])
  const heldCount = (fd?.inbox ?? []).filter((m) => m.status === 'new' && (!m.officeId || m.officeId === office.id)).length
  const agentNames = useMemo(() => Object.fromEntries(staff.map((a) => [a.id, `${a.name}, ${a.title}`])), [staff])

  // A plain function, not a component: a nested component would remount every desk on each clock tick.
  function pod(a: Agent) {
    const d = desk(a); const s = snap?.agents[a.id]; const b = bubbles[a.id]; const pins = signalsFor(a.id).length
    return (
      <button key={a.id} type="button" ref={(el) => { pods.current[a.id] = el }} className={`of-pod is-${d.state}${away[a.id] ? ' is-away' : ''}${a.role === 'chief' ? ' is-chief' : ''}`} style={{ ['--c' as string]: a.look.shirt }} onClick={() => setOpenAgent(a.id)} aria-label={`${a.name}, ${a.title}. ${d.line}`}>
        {b && <span className="of-bubble" role="status">{b.text.length > 110 ? b.text.slice(0, 107) + '…' : b.text}</span>}
        <span className="of-scene">
          {pins > 0 && <span className="of-pin" title={`${pins} live item${pins === 1 ? '' : 's'}`}>{pins}</span>}
          {d.state === 'needs-you' && <span className="of-flag" aria-hidden>!</span>}
          <span className="of-seat"><Peep look={a.look} /></span>
          <span className="of-laptop" aria-hidden><i>{SCREEN[a.screen]}</i></span>
          {d.state === 'idle' && <span className="of-mug" aria-hidden><i /><i /></span>}
          {d.state === 'working' && <span className="of-keys" aria-hidden><i /><i /><i /></span>}
          <span className="of-desk" aria-hidden />
        </span>
        <span className="of-plate"><b>{a.name}</b><em>{a.title}</em>{s && <span className="of-lv" title={`${s.xp} XP`}>L{s.level}</span>}</span>
        <span className="of-xp" aria-hidden><i style={{ width: `${Math.round((s?.progress ?? 0) * 100)}%` }} /></span>
        <span className="of-now"><span className={`of-dot ${d.state}`} />{d.line}</span>
        {d.state === 'working' && d.progress != null && <span className="of-bar" aria-hidden><i style={{ width: `${Math.round(d.progress * 100)}%` }} /></span>}
      </button>
    )
  }

  return (
    <div className="of-root" data-tab={tab} style={{ ['--oc' as string]: office.accent }}>
      <div className="admin-head compact">
        <div>
          <h1>Agent office</h1>
          <p>One head agent, one quality checker and a team of specialists per client. Give a goal, watch it move, approve what matters.</p>
        </div>
        <div className="head-actions">
          <span className={`of-mode ${snap?.mode ?? 'rehearsal'}`}>{snap?.mode === 'drafting' ? 'Drafting mode' : 'Rehearsal mode'}</span>
          <button type="button" className="chip" onClick={() => setExplain((x) => !x)} aria-expanded={explain}>What is real here?</button>
        </div>
      </div>

      {explain && (
        <div className="of-explain card" data-v="floor more">
          <p><b>Real:</b> the team, their skills and limits, how a goal is split and routed, the quality check, your approvals, the scores, and the live inbox items pulled from the rest of this portal.</p>
          <p><b>{snap?.mode === 'drafting' ? 'Drafting mode:' : 'Rehearsal mode:'}</b> {snap?.mode === 'drafting' ? 'each agent writes its packet with a language model. It has no access to live systems or data, so facts it does not have are marked [NEEDED].' : 'each agent hands in a playbook brief: the method for its step applied to your goal. No model is connected, so nothing is written from scratch yet.'}</p>
          <p><b>Never automatic:</b> agents do not publish, send, deploy, charge or pay. Approved packets are work orders for you or a build session to carry out.</p>
          {snap?.storage === 'memory' && <p className="warn">This run is not connected to the database, so missions reset when the server restarts.</p>}
        </div>
      )}

      <div className="of-tabs" role="navigation" aria-label="Offices">
        {offices.map((o) => {
          const ov = snap?.overview[o.id]
          return (
            <Link key={o.id} href={`/admin/office?office=${o.id}`} className={`of-tab${o.id === office.id ? ' on' : ''}`} style={{ ['--oc' as string]: o.accent }} aria-current={o.id === office.id ? 'page' : undefined}>
              <span className="of-tab-emoji">{o.emoji}</span>
              <span className="of-tab-main"><b>{o.name}</b><small>{o.kind}</small></span>
              {ov && ov.waiting > 0 ? <span className="nav-badge amber" title="Waiting on you">{ov.waiting}</span> : ov && ov.active > 0 ? <span className="nav-badge blue" title="Missions running">{ov.active}</span> : null}
            </Link>
          )
        })}
      </div>

      {err && <div className="login-err of-err" role="alert">{err}</div>}

      <div className="stat-strip" data-v="floor">
        <div className="stat-cell"><span className="stat-l">Office level</span><span className="stat-v">{st ? `L${st.level}` : '–'} <small>{st?.levelName ?? ''}</small></span><span className="of-xp wide"><i style={{ width: `${Math.round((st?.progress ?? 0) * 100)}%` }} /></span><span className="stat-s">{st ? `${st.xp} XP${st.next != null ? ` · next level at ${st.next}` : ''}` : 'no data'}</span></div>
        <div className="stat-cell"><span className="stat-l">Missions done</span><span className="stat-v">{st?.missionsDone ?? 0}</span><span className="stat-s">{st?.active ?? 0} running now</span></div>
        <div className="stat-cell"><span className="stat-l">Waiting on you</span><span className={`stat-v${st && st.waiting ? ' amber' : ''}`}>{st?.waiting ?? 0}</span><span className="stat-s">amber and red steps</span></div>
        <div className="stat-cell"><span className="stat-l">Right first time</span><span className="stat-v">{st?.firstPass == null ? '–' : `${Math.round(st.firstPass * 100)}%`}</span><span className="stat-s">{st?.tasksDone ?? 0} steps finished</span></div>
        <div className="stat-cell"><span className="stat-l">Streak</span><span className="stat-v">{st?.streak ?? 0}<small> day{st?.streak === 1 ? '' : 's'}</small></span><span className="stat-s">days in a row with a finished mission</span></div>
      </div>

      <div className="of-grid">
        <div className="stack">
          <section data-v="floor" className="of-floor" ref={floor} aria-label={`${office.name} floor`}>
            <div className="of-wall">
              <div className="of-plaque"><span>{office.emoji}</span><div><b>{office.name}</b><small>{office.client}</small></div></div>
              <div className="of-board" aria-label="Mission board">
                <h3>Mission board</h3>
                {(snap?.missions ?? []).filter((m) => m.status === 'active').length === 0 ? <p>No mission running. Give Vee a goal below.</p> : (snap?.missions ?? []).filter((m) => m.status === 'active').slice(0, 3).map((m) => {
                  const ts = (snap?.tasks ?? []).filter((t) => t.missionId === m.id); const dn = ts.filter((t) => t.status === 'done').length
                  return <div key={m.id} className="of-board-row"><span>{m.goal}</span><i><b style={{ width: `${ts.length ? (dn / ts.length) * 100 : 0}%` }} /></i><em>{dn}/{ts.length}</em></div>
                })}
              </div>
              <div className="of-window" aria-hidden><i /><i /></div>
              <div className="of-clock" title="Office time (Pacific)">{nowTick ? new Date(nowTick).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Los_Angeles' }) : ''}</div>
            </div>
            <div className="of-row lead">
              {lead.map(pod)}
              <a href="#of-needs" onClick={() => setTab('you')} ref={(el) => { pods.current.you = el }} className={`of-pod of-you${waiting.length ? ' is-needs-you' : ' is-idle'}`} style={{ ['--c' as string]: '#f8fafc' }} aria-label={`Your desk. ${waiting.length} waiting on you.`}>
                <span className="of-scene">
                  {waiting.length > 0 && <span className="of-flag" aria-hidden>{waiting.length}</span>}
                  <span className="of-seat"><Peep look={YOU_LOOK} /></span>
                  <span className="of-tray" aria-hidden>{waiting.slice(0, 3).map((t) => <i key={t.id} className={t.risk} />)}</span>
                  <span className="of-desk" aria-hidden />
                </span>
                <span className="of-plate"><b>You</b><em>Owner · approvals</em></span>
                <span className="of-xp" aria-hidden><i style={{ width: 0 }} /></span>
                <span className="of-now"><span className={`of-dot ${waiting.length ? 'needs-you' : 'idle'}`} />{waiting.length ? `${waiting.length} waiting for your decision` : 'Nothing needs you'}</span>
              </a>
            </div>
            <div className="of-row team">{team.map(pod)}</div>
            <div className="of-rules"><b>House rules</b>{office.rules.map((r) => <span key={r}>{r}</span>)}</div>
            {walks.slice(0, 1).map((w) => <span key={w.id} data-walk={w.id} className="of-walker" aria-hidden><Peep look={byId[w.agentId]?.look ?? YOU_LOOK} size={44} /><i>📄</i></span>)}
          </section>

          {compose && <div className="of-veil of-sheet-veil" onClick={() => setCompose(false)} />}
          <section data-v="floor" className={`card of-control${compose ? ' open' : ''}`}>
            <div className="card-head"><h2>Give Vee a goal</h2><span className="muted">She plans it, picks the specialists and chases it to done</span></div>
            <form className="of-goal" onSubmit={(e) => { e.preventDefault(); launch(goal) }}>
              <input ref={goalRef} value={goal} onChange={(e) => setGoal(e.target.value)} maxLength={GOAL_MAX} placeholder={`e.g. ${office.quick[0]}`} aria-label="Goal for the team" />
              <button type="submit" className="of-btn primary" disabled={busy === 'mission' || goal.trim().length < 4}>{busy === 'mission' ? 'Planning…' : 'Start mission'}</button>
            </form>
            <div className="filters">{office.quick.map((q) => <button key={q} type="button" className="chip" disabled={busy === 'mission'} onClick={() => launch(q)}>{q}</button>)}</div>
          </section>

          <section className="card" data-v="work" id="of-work">
            <div className="card-head"><h2>Missions</h2><span className="muted">{snap?.missions.length ?? 0} shown</span></div>
            {(snap?.missions.length ?? 0) === 0 ? <p className="empty">No missions yet. Start one above, or click any desk to hand that agent a single task.</p> : (
              <div className="of-missions">
                {snap!.missions.map((m) => <MissionCard key={m.id} m={m} tasks={snap!.tasks.filter((t) => t.missionId === m.id)} nameOf={nameOf} now={nowTick} onOpen={setPacket} onStop={() => post({ action: 'cancel', missionId: m.id }, 'cancel' + m.id)} stopping={busy === 'cancel' + m.id} />)}
              </div>
            )}
          </section>
        </div>

        <div className="stack">
          <section className="card" id="of-needs" data-v="you">
            <div className="card-head"><h2>Needs you</h2><span className="muted">{waiting.length}</span></div>
            {waiting.length === 0 ? <p className="empty">Nothing is waiting. Green work finishes on its own; anything public or financial stops here.</p> : waiting.map((t) => (
              <div key={t.id} className={`of-ask ${t.risk}`}>
                <div className="of-ask-top"><span className={`of-risk ${t.risk}`}>{RISK_LABEL[t.risk]}</span><b>{t.title}</b></div>
                <small>{nameOf(t.agentId)} · {missionOf(t)?.goal}</small>
                {t.reviewNote && <p className="of-ask-note">Tess: {t.reviewNote}</p>}
                {sendBack === t.id ? (
                  <form className="of-ask-form" onSubmit={async (e) => { e.preventDefault(); if (await post({ action: 'sendback', taskId: t.id, note }, 'sb' + t.id)) { setSendBack(null); setNote('') } }}>
                    <input autoFocus value={note} onChange={(e) => setNote(e.target.value)} maxLength={NOTE_MAX} placeholder="What should change?" aria-label="Note for the agent" />
                    <button type="submit" className="of-btn" disabled={busy === 'sb' + t.id || note.trim().length < 2}>Send back</button>
                    <button type="button" className="of-btn ghost" onClick={() => { setSendBack(null); setNote('') }}>Cancel</button>
                  </form>
                ) : (
                  <div className="of-ask-actions">
                    <button type="button" className="of-btn ghost" onClick={() => setPacket(t.id)}>Read it</button>
                    <button type="button" className="of-btn" onClick={() => { setSendBack(t.id); setNote('') }}>Send back</button>
                    <button type="button" className="of-btn primary" disabled={busy === 'ap' + t.id} onClick={() => post({ action: 'approve', taskId: t.id }, 'ap' + t.id)}>{busy === 'ap' + t.id ? 'Approving…' : 'Approve'}</button>
                  </div>
                )}
              </div>
            ))}
          </section>

          <div data-v="desk" className="stack"><FrontDesk desk={fd} office={office} offices={offices} staff={staff} allAgents={agentNames} post={deskPost} busy={busy} now={nowTick} onOpenMission={() => { setTab('work'); document.getElementById('of-work')?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }} /></div>

          <section className="card" data-v="more">
            <div className="card-head"><h2>Office chatter</h2><span className="muted">who said what to whom</span></div>
            {feed.length === 0 ? <p className="empty">Quiet. The team talks here when a mission is running.</p> : (
              <ol className="of-feed">
                {feed.map((e: OfficeEvent) => (
                  <li key={e.id} className={`k-${e.kind}`}>
                    <span className="of-feed-who"><b>{nameOf(e.from)}</b>{e.to && <> → <b>{nameOf(e.to)}</b></>}<time>{ago(e.at, nowTick)}</time></span>
                    <span>{e.body}</span>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section className="card" data-v="more">
            <div className="card-head"><h2>Live inbox</h2><span className="muted">real items from this portal</span></div>
            {signals.length === 0 ? <p className="empty">{office.projectIds.length ? 'Nothing open for this client right now.' : 'No project is connected to this office yet, so there is nothing live to show.'}</p> : (
              <div className="action-list">
                {signals.map((s) => (
                  <div key={s.id} className={`action tone-${s.tone} of-signal`}>
                    <span className="action-ico">{nameOf(s.agentId).slice(0, 1)}</span>
                    <span className="action-body"><b title={s.title}>{s.title}</b><small>{nameOf(s.agentId)}{s.sub ? ` · ${s.sub}` : ''}</small></span>
                    <span className="of-signal-actions">
                      <Link href={s.href} className="chip" target={s.href.startsWith('http') ? '_blank' : undefined}>Open</Link>
                      <button type="button" className="chip" disabled={busy === 'mission'} onClick={() => launch(s.title.slice(0, GOAL_MAX))}>Hand to Vee</button>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="card of-install" data-v="more">
            <div className="card-head"><h2>Use it like an app</h2></div>
            <p className="prose">iPhone: open this page in Safari, tap Share, then “Add to Home Screen”. Android: open the browser menu and tap “Install app”. It opens full screen with its own icon; you still sign in with your passkey.</p>
          </section>

          <section className="card" data-v="more">
            <div className="card-head"><h2>Badges</h2><span className="muted">{snap?.badges.filter((b) => b.earned).length ?? 0}/{snap?.badges.length ?? 0}</span></div>
            <div className="of-badges">{(snap?.badges ?? []).map((b) => <span key={b.id} className={`of-badge${b.earned ? ' on' : ''}`} title={b.hint}><i>{b.earned ? '★' : '☆'}</i>{b.label}<small>{b.hint}</small></span>)}</div>
          </section>
        </div>
      </div>

      <button type="button" className="of-fab" onClick={() => { setTab('floor'); setCompose(true); setTimeout(() => goalRef.current?.focus(), 60) }} aria-label="Give Vee a goal">+</button>
      <div className="of-tabbar" role="tablist" aria-label="Office sections">
        {([['floor', '▦', 'Floor', 0], ['work', '≡', 'Missions', st?.active ?? 0], ['you', '✓', 'You', waiting.length], ['desk', '☎', 'Desk', heldCount], ['more', '⋯', 'More', 0]] as [Tab, string, string, number][]).map(([id, ico, lbl, n]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => { setTab(id); setCompose(false); window.scrollTo({ top: 0 }) }}>
            <i aria-hidden>{ico}</i><span>{lbl}</span>{n > 0 && <b className={id === 'work' ? 'calm' : ''}>{n}</b>}
          </button>
        ))}
      </div>

      {agent && (
        <div className="of-veil" onClick={() => setOpenAgent(null)}>
          <aside className="of-drawer" role="dialog" aria-modal="true" aria-label={`${agent.name}, ${agent.title}`} onClick={(e) => e.stopPropagation()}>
            <button type="button" className="of-x" onClick={() => setOpenAgent(null)} aria-label="Close">✕</button>
            <div className="of-id" style={{ ['--c' as string]: agent.look.shirt }}>
              <span className="of-id-face"><Peep look={agent.look} size={84} /></span>
              <div><h2>{agent.name}</h2><p>{agent.title} · {ROLE_LABEL[agent.role]}{agent.office === '*' ? ' · shared by every office' : ''}</p>
                {snap?.agents[agent.id] && <p className="of-id-lv">Level {snap.agents[agent.id].level} {snap.agents[agent.id].levelName} · {snap.agents[agent.id].xp} XP · {snap.agents[agent.id].done} steps done{snap.agents[agent.id].sentBack ? ` · ${snap.agents[agent.id].sentBack} sent back` : ''}</p>}
              </div>
            </div>
            <p className="prose">{agent.oneLiner}</p>
            <div className="of-nowbox"><span className={`of-dot ${desk(agent).state}`} />{desk(agent).line}</div>

            <form className="of-goal" onSubmit={(e) => { e.preventDefault(); launch(direct, agent.id) }}>
              <input value={direct} onChange={(e) => setDirect(e.target.value)} maxLength={GOAL_MAX} placeholder={`Give ${agent.name} one task`} aria-label={`Task for ${agent.name}`} />
              <button type="submit" className="of-btn primary" disabled={busy === 'direct' || direct.trim().length < 4}>{busy === 'direct' ? 'Sending…' : 'Assign'}</button>
            </form>

            <h3>Skills</h3><div className="proj-meta">{agent.skills.map((s) => <span key={s} className="tag blue">{s}</span>)}</div>
            <h3>Works in</h3><div className="proj-meta">{agent.tools.map((s) => <span key={s} className="tag">{s}</span>)}</div>
            <h3>Will not do alone</h3><ul className="plain">{agent.guardrails.map((g) => <li key={g}>{g}</li>)}</ul>
            <h3>Judged on</h3><div className="proj-meta">{agent.kpis.map((s) => <span key={s} className="tag green">{s}</span>)}</div>
            {signalsFor(agent.id).length > 0 && <><h3>Live inbox</h3><ul className="plain">{signalsFor(agent.id).map((s) => <li key={s.id}><Link href={s.href} className="muted-link">{s.title}</Link></li>)}</ul></>}
            <h3>Recent work</h3>
            {(snap?.tasks ?? []).filter((t) => t.agentId === agent.id).length === 0 ? <p className="empty">Nothing yet.</p> : (
              <ul className="of-recent">{(snap?.tasks ?? []).filter((t) => t.agentId === agent.id).slice(0, 8).map((t) => <li key={t.id}><button type="button" disabled={!t.output} onClick={() => setPacket(t.id)}><span className={`status ${t.status === 'done' ? 'done' : t.status === 'approval' ? 'doing' : t.status === 'cancelled' ? 'internal' : 'todo'}`}>{STATUS_LABEL[t.status]}</span><b>{t.title}</b></button></li>)}</ul>
            )}
            <details className="fyi"><summary>Standing brief</summary><p className="prose of-charter">{agent.charter}</p></details>
          </aside>
        </div>
      )}

      {openTask && (
        <div className="of-veil top" onClick={() => setPacket(null)}>
          <div className="of-packet" role="dialog" aria-modal="true" aria-label={openTask.title} onClick={(e) => e.stopPropagation()}>
            <button type="button" className="of-x" onClick={() => setPacket(null)} aria-label="Close">✕</button>
            <div className="of-ask-top"><span className={`of-risk ${openTask.risk}`}>{RISK_LABEL[openTask.risk]}</span><h2>{openTask.title}</h2></div>
            <p className="muted">{nameOf(openTask.agentId)} · {STATUS_LABEL[openTask.status]} · {openTask.source === 'model' ? 'written by a model, unverified' : 'playbook brief'}{openTask.revisions ? ` · revision ${openTask.revisions}` : ''}</p>
            <pre>{openTask.output ?? 'Nothing handed in yet.'}</pre>
            {openTask.reviewNote && <p className="of-ask-note">Tess: {openTask.reviewNote}</p>}
            <div className="of-ask-actions">
              <button type="button" className="of-btn ghost" onClick={async () => { try { await navigator.clipboard.writeText(`WORK ORDER\nClient: ${office.client}\nGoal: ${missionOf(openTask)?.goal ?? ''}\nStep: ${openTask.title} (${nameOf(openTask.agentId)})\n\n${openTask.output ?? ''}`); setCopied(true); setTimeout(() => setCopied(false), 1800) } catch { setErr('Copy was blocked by the browser.') } }}>{copied ? 'Copied' : 'Copy as work order'}</button>
              {openTask.status === 'approval' && <button type="button" className="of-btn primary" disabled={busy === 'ap' + openTask.id} onClick={async () => { if (await post({ action: 'approve', taskId: openTask.id }, 'ap' + openTask.id)) setPacket(null) }}>Approve</button>}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function MissionCard({ m, tasks, nameOf, now, onOpen, onStop, stopping }: { m: Mission; tasks: Task[]; nameOf: (id?: string) => string; now: number; onOpen: (id: string) => void; onStop: () => void; stopping: boolean }) {
  const [sure, setSure] = useState(false)
  return (
    <article className={`of-mission ${m.status}`}>
      <header>
        <div><b>{m.goal}</b><small>{KIND_LABEL[m.kind]} · {m.status === 'active' ? `started ${clock(m.createdAt)}` : m.status === 'done' ? `finished ${ago(m.doneAt ?? m.createdAt, now)}` : 'stopped'}</small></div>
        {m.status === 'active' ? (sure
          ? <span className="payout-confirm">Stop it? <button type="button" className="chip" disabled={stopping} onClick={onStop}>Yes, stop</button><button type="button" className="chip" onClick={() => setSure(false)}>No</button></span>
          : <button type="button" className="chip" onClick={() => setSure(true)}>Stop</button>)
          : <span className={`status ${m.status === 'done' ? 'done' : 'internal'}`}>{m.status === 'done' ? 'Done' : 'Stopped'}</span>}
      </header>
      <ol className="of-steps">
        {tasks.map((t) => (
          <li key={t.id} className={`s-${t.status} r-${t.risk}`}>
            <button type="button" disabled={!t.output} onClick={() => onOpen(t.id)} title={t.output ? 'Read what was handed in' : STATUS_LABEL[t.status]}>
              <span className="of-step-dot" aria-hidden />
              <span className="of-step-main"><b>{t.title}</b><small>{nameOf(t.agentId)} · {STATUS_LABEL[t.status]}{t.revisions ? ` · rev ${t.revisions}` : ''}</small></span>
              {t.risk !== 'green' && <span className={`of-risk ${t.risk}`}>{t.risk === 'red' ? 'Red' : 'Your OK'}</span>}
            </button>
          </li>
        ))}
      </ol>
    </article>
  )
}
