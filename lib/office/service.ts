/**
 * What the portal can ask the office to do. Each function takes the store, so tests can
 * run the same code against the in-memory store.
 */
import { AGENTS, OFFICES, agentById, officeById, specialistsOf, staffOf } from './roster'
import { MAX_ACTIVE_PER_OFFICE, XP_MISSION, XP_REVIEW, advance, cleanGoal, decide, levelOf, plan, stepOf, streak, taskXp, DRAFT_TIMEOUT_MS, type Mission, type Mode, type OfficeEvent, type Task } from './engine'
import { say, type Step } from './playbooks'
import type { MissionLite, Store, TaskLite } from './store'

export type Fail = { ok: false; error: string; status: number }
export type Who = { email: string; role: 'admin' | 'member' }
export type DraftJob = { taskId: string; agentId: string; officeId: string; goal: string; step: Step; inputs: { from: string; title: string; text: string }[]; feedback?: string }

export async function createMission(store: Store, a: { officeId: unknown; goal: unknown; agentId?: unknown; by: Who; mode: Mode; now: number; newId: (p: string) => string }): Promise<{ ok: true; missionId: string } | Fail> {
  const office = typeof a.officeId === 'string' ? officeById(a.officeId) : undefined
  if (!office) return { ok: false, error: 'Unknown office.', status: 400 }
  const goal = cleanGoal(a.goal)
  if (!goal) return { ok: false, error: 'Describe the goal in a sentence (4 to 280 characters).', status: 400 }
  let agentId: string | undefined
  if (a.agentId != null && a.agentId !== '') {
    const ag = typeof a.agentId === 'string' ? agentById(a.agentId) : undefined
    if (!ag || (ag.office !== '*' && ag.office !== office.id)) return { ok: false, error: 'That agent does not work in this office.', status: 400 }
    agentId = ag.id
  }
  return store.tx<{ ok: true; missionId: string } | Fail>(office.id, (active) => {
    if (active.missions.length >= MAX_ACTIVE_PER_OFFICE) return { result: { ok: false as const, error: `This office already has ${MAX_ACTIVE_PER_OFFICE} missions running. Finish or stop one first.`, status: 409 } }
    if (active.missions.some((m) => m.goal.toLowerCase() === goal.toLowerCase())) return { result: { ok: false as const, error: 'That mission is already running.', status: 409 } }
    const p = plan({ officeId: office.id, goal, agentId, mode: a.mode, by: a.by.email, now: a.now, newId: a.newId })
    const first = advance(p.mission, p.tasks, a.now)
    const merged = p.tasks.map((t) => first.changed.find((c) => c.id === t.id) ?? t)
    return { result: { ok: true as const, missionId: p.mission.id }, insert: { mission: p.mission, tasks: merged }, events: [...p.events, ...first.events] }
  })
}

/** Move every active mission in the office forward to now. Returns model drafts that should be written. */
export async function tick(store: Store, officeId: string, now: number): Promise<DraftJob[]> {
  return store.tx<DraftJob[]>(officeId, (active) => {
    const tasksOut: Task[] = []; const missionsOut: Mission[] = []; const events: OfficeEvent[] = []; const jobs: DraftJob[] = []
    for (const m of active.missions) {
      const mine = active.tasks.filter((t) => t.missionId === m.id)
      const adv = advance(m, mine, now)
      const cur = mine.map((t) => adv.changed.find((c) => c.id === t.id) ?? t)
      const dirty = new Map(adv.changed.map((t) => [t.id, t]))
      if (m.mode === 'drafting' && !adv.mission) {
        for (const t of cur) {
          // Claimed once only: if the model never answers, the engine falls back to the playbook brief.
          if (t.status !== 'working' || t.output || t.draftClaimedAt != null || jobs.length >= 3) continue
          const claimed = { ...t, draftClaimedAt: now }
          dirty.set(t.id, claimed)
          const inputs = t.dependsOn.map((d) => cur.find((x) => x.id === d)).filter((x): x is Task => Boolean(x?.output)).map((x) => ({ from: agentById(x.agentId)?.name ?? x.agentId, title: x.title, text: x.output! }))
          jobs.push({ taskId: t.id, agentId: t.agentId, officeId, goal: m.goal, step: stepOf(m, t), inputs, feedback: t.feedback })
        }
      }
      tasksOut.push(...dirty.values()); events.push(...adv.events)
      if (adv.mission) missionsOut.push(adv.mission)
    }
    return { result: jobs, tasks: tasksOut, missions: missionsOut, events }
  })
}

/** The model failed: let the next tick fall back to the playbook brief straight away. */
export async function giveUpDraft(store: Store, officeId: string, taskId: string, now: number): Promise<void> {
  await store.tx(officeId, (active) => {
    const t = active.tasks.find((x) => x.id === taskId)
    if (!t || t.status !== 'working' || t.output) return { result: undefined }
    return { result: undefined, tasks: [{ ...t, draftClaimedAt: now - DRAFT_TIMEOUT_MS }] }
  })
}

export async function decideTask(store: Store, a: { officeId: unknown; taskId: unknown; action: unknown; note?: unknown; by: Who; now: number }): Promise<{ ok: true } | Fail> {
  const office = typeof a.officeId === 'string' ? officeById(a.officeId) : undefined
  if (!office) return { ok: false, error: 'Unknown office.', status: 400 }
  if (typeof a.taskId !== 'string' || !/^tk_[A-Za-z0-9_-]{6,40}$/.test(a.taskId)) return { ok: false, error: 'Unknown step.', status: 400 }
  if (a.action !== 'approve' && a.action !== 'sendback') return { ok: false, error: 'Unknown action.', status: 400 }
  const action = a.action; const taskId = a.taskId
  return store.tx<{ ok: true } | Fail>(office.id, (active) => {
    const task = active.tasks.find((t) => t.id === taskId)
    const mission = task && active.missions.find((m) => m.id === task.missionId)
    if (!task || !mission) return { result: { ok: false as const, error: 'This step is not waiting for a decision any more.', status: 409 } }
    const d = decide(mission, task, action, a.note, a.by, a.now)
    if (!d.ok) return { result: d }
    // If that was the last open step, close the mission in the same write.
    const after = advance(mission, active.tasks.filter((t) => t.missionId === mission.id).map((t) => (t.id === task.id ? d.task : t)), a.now)
    const moved = new Set(after.changed.map((t) => t.id))
    const tasks = [...(moved.has(d.task.id) ? [] : [d.task]), ...after.changed]
    return { result: { ok: true as const }, tasks, missions: after.mission ? [after.mission] : [], events: [...d.events, ...after.events] }
  })
}

export async function cancelMission(store: Store, a: { officeId: unknown; missionId: unknown; by: Who; now: number }): Promise<{ ok: true } | Fail> {
  const office = typeof a.officeId === 'string' ? officeById(a.officeId) : undefined
  if (!office) return { ok: false, error: 'Unknown office.', status: 400 }
  if (typeof a.missionId !== 'string' || !/^mi_[A-Za-z0-9_-]{6,40}$/.test(a.missionId)) return { ok: false, error: 'Unknown mission.', status: 400 }
  const missionId = a.missionId
  return store.tx<{ ok: true } | Fail>(office.id, (active) => {
    const m = active.missions.find((x) => x.id === missionId)
    if (!m) return { result: { ok: false as const, error: 'That mission is not running.', status: 409 } }
    const tasks = active.tasks.filter((t) => t.missionId === m.id && t.status !== 'done').map((t) => ({ ...t, status: 'cancelled' as const }))
    return { result: { ok: true as const }, missions: [{ ...m, status: 'cancelled' as const, doneAt: a.now }], tasks, events: [{ officeId: office.id, missionId: m.id, from: 'chief', to: 'you', kind: 'cancelled' as const, body: say.cancelled(m.goal), at: a.now }] }
  })
}

// ── What the floor shows ────────────────────────────────────────────────────
export type AgentStat = { done: number; xp: number; sentBack: number; level: number; levelName: string; progress: number; next: number | null }
export type Badge = { id: string; label: string; hint: string; earned: boolean }
export type Snapshot = {
  officeId: string; now: number; mode: Mode; storage: 'db' | 'memory'
  missions: Mission[]; tasks: Task[]; events: OfficeEvent[]
  agents: Record<string, AgentStat>
  stats: { active: number; missionsDone: number; tasksDone: number; waiting: number; firstPass: number | null; streak: number; xp: number; level: number; levelName: string; progress: number; next: number | null }
  badges: Badge[]
  overview: Record<string, { active: number; waiting: number }>
}

const dayPT = (t: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t))

export function scoreboard(officeId: string, lite: { missions: MissionLite[]; tasks: TaskLite[] }, now: number) {
  const done = lite.tasks.filter((t) => t.status === 'done')
  const missionsDoneAll = lite.missions.filter((m) => m.status === 'done')
  const agents: Record<string, AgentStat> = {}
  for (const a of staffOf(officeId)) {
    const mine = done.filter((t) => t.agentId === a.id)
    let xp = mine.reduce((s, t) => s + taskXp(t.risk, t.revisions), 0)
    if (a.role === 'qa') xp += XP_REVIEW * lite.tasks.filter((t) => t.reviewed).length
    if (a.role === 'chief') xp += XP_MISSION * missionsDoneAll.length
    const lv = levelOf(xp)
    agents[a.id] = { done: mine.length, xp, sentBack: lite.tasks.filter((t) => t.agentId === a.id).reduce((s, t) => s + t.revisions, 0), level: lv.level, levelName: lv.name, progress: lv.progress, next: lv.next }
  }
  const here = lite.tasks.filter((t) => t.officeId === officeId)
  const hereDone = here.filter((t) => t.status === 'done')
  const missionsHere = lite.missions.filter((m) => m.officeId === officeId)
  const missionsDone = missionsHere.filter((m) => m.status === 'done')
  const activeIds = new Set(missionsHere.filter((m) => m.status === 'active').map((m) => m.id))
  const officeXp = hereDone.reduce((s, t) => s + taskXp(t.risk, t.revisions), 0) + XP_MISSION * missionsDone.length
  const lv = levelOf(Math.floor(officeXp / 3))
  const cleanMission = missionsDone.some((m) => { const ts = here.filter((t) => t.missionId === m.id); return ts.length > 1 && ts.every((t) => t.revisions === 0) })
  const everyone = specialistsOf(officeId)
  const badges: Badge[] = [
    { id: 'first', label: 'First mission', hint: 'Finish one mission', earned: missionsDone.length >= 1 },
    { id: 'clean', label: 'Clean sweep', hint: 'A multi-step mission with nothing sent back', earned: cleanMission },
    { id: 'five', label: 'Five done', hint: 'Finish five missions', earned: missionsDone.length >= 5 },
    { id: 'red', label: 'Careful with money', hint: 'A red step approved by a human', earned: hereDone.some((t) => t.risk === 'red' && t.decided) },
    { id: 'all', label: 'Full house', hint: 'Every specialist has finished a step', earned: everyone.length > 0 && everyone.every((a) => hereDone.some((t) => t.agentId === a.id)) },
  ]
  const overview: Snapshot['overview'] = {}
  for (const o of OFFICES) {
    const act = new Set(lite.missions.filter((m) => m.officeId === o.id && m.status === 'active').map((m) => m.id))
    overview[o.id] = { active: act.size, waiting: lite.tasks.filter((t) => t.status === 'approval' && act.has(t.missionId)).length }
  }
  return {
    agents, badges, overview,
    stats: {
      active: activeIds.size, missionsDone: missionsDone.length, tasksDone: hereDone.length,
      waiting: here.filter((t) => t.status === 'approval' && activeIds.has(t.missionId)).length,
      firstPass: hereDone.length ? hereDone.filter((t) => t.revisions === 0).length / hereDone.length : null,
      streak: streak(missionsDone.filter((m) => m.doneAt).map((m) => dayPT(m.doneAt!)), dayPT(now)),
      xp: officeXp, level: lv.level, levelName: lv.name, progress: lv.progress, next: lv.next == null ? null : lv.next * 3,
    },
  }
}

export async function snapshot(store: Store, officeId: string, mode: Mode, now: number): Promise<Snapshot> {
  const [r, lite] = await Promise.all([store.read(officeId, 6, 60), store.lite()])
  return { officeId, now, mode, storage: store.kind, missions: r.missions, tasks: r.tasks, events: r.events, ...scoreboard(officeId, lite, now) }
}

export const knownAgentIds = () => AGENTS.map((a) => a.id)
