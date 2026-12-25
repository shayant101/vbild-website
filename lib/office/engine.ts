/**
 * The office engine: pure functions, no I/O.
 *
 *   plan()     goal -> mission + tasks (the head agent's job)
 *   advance()  moves tasks along as time passes: queued -> working -> review -> approval | done
 *   decide()   a human approves a task or sends it back
 *
 * Green work finishes after the quality check. Amber and red work always stops in
 * "approval" until a human decides. Nothing here touches an outside system.
 */
import { agentById, officeById, specialistsOf, whoCovers, type Agent } from './roster'
import { bestMatch, classify, generalStep, playbookBrief, reviewNote, say, stepsFor, type MissionKind, type Risk, type Step } from './playbooks'

export type TaskStatus = 'queued' | 'working' | 'review' | 'approval' | 'done' | 'cancelled'
export type Mode = 'rehearsal' | 'drafting'
export type Mission = { id: string; officeId: string; goal: string; kind: MissionKind; status: 'active' | 'done' | 'cancelled'; mode: Mode; createdBy: string; createdAt: number; doneAt?: number }
export type Task = {
  id: string; missionId: string; officeId: string; agentId: string; seq: number; key: string; title: string
  status: TaskStatus; risk: Risk; dependsOn: string[]; durationMs: number
  startedAt?: number; reviewAt?: number; doneAt?: number
  output?: string; source?: 'playbook' | 'model'; reviewNote?: string; feedback?: string; revisions: number; decidedBy?: string
  draftClaimedAt?: number
}
export type OfficeEvent = { id?: number; officeId: string; missionId?: string; taskId?: string; from: string; to?: string; kind: 'plan' | 'start' | 'handoff' | 'review' | 'passed' | 'approval' | 'approved' | 'sentback' | 'done' | 'cancelled' | 'note'; body: string; at: number }

export const YOU = 'you'
export const REVIEW_MS = 4500
export const DRAFT_TIMEOUT_MS = 75_000
export const MAX_ACTIVE_PER_OFFICE = 4
export const GOAL_MIN = 4
export const GOAL_MAX = 280
export const NOTE_MAX = 400

const hash = (s: string) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h }
/** How long a step sits in "working" before its packet is handed in (rehearsal pacing). */
const durationFor = (seed: string) => 7000 + (hash(seed) % 6) * 1000

export function cleanGoal(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const g = raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()
  return g.length < GOAL_MIN || g.length > GOAL_MAX ? null : g
}

export type PlanInput = { officeId: string; goal: string; agentId?: string; mode: Mode; by: string; now: number; newId: (prefix: string) => string }
export type PlanResult = { mission: Mission; tasks: Task[]; events: OfficeEvent[] }

export function plan(inp: PlanInput): PlanResult {
  const office = officeById(inp.officeId)
  if (!office) throw new Error('Unknown office')
  let kind: MissionKind
  let steps: Step[]
  const pinned = new Map<string, Agent>()
  if (inp.agentId) {
    const a = agentById(inp.agentId)
    if (!a || (a.office !== '*' && a.office !== office.id)) throw new Error('That agent does not work in this office')
    kind = 'direct'
    steps = [generalStep(inp.goal)]
    pinned.set('task', a)
  } else {
    kind = classify(inp.goal)
    steps = stepsFor(kind, inp.goal)
    if (kind === 'general') pinned.set('task', bestMatch(inp.goal, specialistsOf(office.id)) ?? agentById('chief')!)
  }
  const missionId = inp.newId('mi')
  const idOf = new Map(steps.map((s) => [s.key, inp.newId('tk')]))
  const tasks: Task[] = steps.map((s, i) => {
    const agent = pinned.get(s.key) ?? whoCovers(office.id, s.roles[0] ?? 'chief', s.roles.slice(1))
    return {
      id: idOf.get(s.key)!, missionId, officeId: office.id, agentId: agent.id, seq: i, key: s.key, title: s.title,
      status: 'queued', risk: s.risk, dependsOn: s.after.map((k) => idOf.get(k)!).filter(Boolean), durationMs: durationFor(missionId + s.key), revisions: 0,
    }
  })
  const mission: Mission = { id: missionId, officeId: office.id, goal: inp.goal, kind, status: 'active', mode: inp.mode, createdBy: inp.by, createdAt: inp.now }
  const names = [...new Set(tasks.map((t) => agentById(t.agentId)!.name))]
  const events: OfficeEvent[] = [{ officeId: office.id, missionId, from: 'chief', kind: 'plan', body: say.plan(inp.goal, names, kind), at: inp.now }]
  return { mission, tasks, events }
}

/** The step definition behind a task (for briefs and prompts). */
export function stepOf(mission: Mission, task: Task): Step {
  if (mission.kind === 'general' || mission.kind === 'direct') return generalStep(mission.goal)
  return stepsFor(mission.kind, mission.goal).find((s) => s.key === task.key) ?? generalStep(mission.goal)
}

export type Advance = { changed: Task[]; mission?: Mission; events: OfficeEvent[] }

/**
 * Move one mission forward to `now`. Mutates copies and returns only what changed.
 * Safe to call as often as you like: with no time passed, nothing changes.
 */
export function advance(mission: Mission, tasksIn: Task[], now: number): Advance {
  const out: Advance = { changed: [], events: [] }
  if (mission.status !== 'active') return out
  const office = officeById(mission.officeId)!
  const tasks = tasksIn.map((t) => ({ ...t })).sort((a, b) => a.seq - b.seq)
  const byId = new Map(tasks.map((t) => [t.id, t]))
  const touched = new Set<string>()
  const ev = (e: Omit<OfficeEvent, 'officeId' | 'missionId' | 'at'>) => out.events.push({ officeId: mission.officeId, missionId: mission.id, at: now, ...e })

  for (let pass = 0; pass < 12; pass++) {
    let moved = false
    for (const t of tasks) {
      const agent = agentById(t.agentId)!
      if (t.status === 'queued') {
        const deps = t.dependsOn.map((d) => byId.get(d)).filter(Boolean) as Task[]
        if (!deps.every((d) => d.status === 'done')) continue
        t.status = 'working'; t.startedAt = now; touched.add(t.id); moved = true
        const givers = deps.filter((d) => d.agentId !== t.agentId)
        if (givers.length) for (const d of givers) ev({ taskId: t.id, from: d.agentId, to: t.agentId, kind: 'handoff', body: say.handoff(d.title, t.title, t.id + d.id) })
        else ev({ taskId: t.id, from: t.agentId, kind: 'start', body: say.start(t.title, t.id) })
      } else if (t.status === 'working') {
        if (now - (t.startedAt ?? now) < t.durationMs) continue
        if (!t.output) {
          const waitingOnModel = mission.mode === 'drafting' && now - (t.draftClaimedAt ?? t.startedAt ?? now) < DRAFT_TIMEOUT_MS
          if (waitingOnModel) continue
          t.output = playbookBrief(stepOf(mission, t), mission.goal, agent, office, t.feedback)
          t.source = 'playbook'
          if (mission.mode === 'drafting') ev({ taskId: t.id, from: t.agentId, kind: 'note', body: say.draftFell(t.title) })
        }
        t.status = 'review'; t.reviewAt = now; touched.add(t.id); moved = true
        ev({ taskId: t.id, from: t.agentId, to: 'qa', kind: 'review', body: say.toReview(t.title, t.source ?? 'playbook', t.id + t.revisions) })
      } else if (t.status === 'review') {
        if (now - (t.reviewAt ?? now) < REVIEW_MS) continue
        t.reviewNote = reviewNote(t.risk, t.source ?? 'playbook', t.revisions)
        touched.add(t.id); moved = true
        if (t.risk === 'green') { t.status = 'done'; t.doneAt = now; ev({ taskId: t.id, from: 'qa', to: t.agentId, kind: 'passed', body: say.passed(t.title) }) }
        else { t.status = 'approval'; ev({ taskId: t.id, from: 'qa', to: YOU, kind: 'approval', body: say.needsYou(t.title, t.risk) }) }
      }
    }
    if (!moved) break
  }

  if (tasks.every((t) => t.status === 'done' || t.status === 'cancelled') && tasks.some((t) => t.status === 'done')) {
    const asked = tasks.filter((t) => t.decidedBy).length
    out.mission = { ...mission, status: 'done', doneAt: now }
    ev({ from: 'chief', to: YOU, kind: 'done', body: say.done(mission.goal, tasks.filter((t) => t.status === 'done').length, asked) })
  }
  out.changed = tasks.filter((t) => touched.has(t.id))
  return out
}

export type Decision = { ok: true; task: Task; events: OfficeEvent[] } | { ok: false; error: string; status: number }

/** A human decides on a task waiting in approval. Red work needs an admin. */
export function decide(mission: Mission, task: Task, action: 'approve' | 'sendback', noteRaw: unknown, by: { email: string; role: 'admin' | 'member' }, now: number): Decision {
  if (mission.status !== 'active') return { ok: false, error: 'This mission is no longer active.', status: 409 }
  if (task.status !== 'approval') return { ok: false, error: 'This step is not waiting for a decision any more.', status: 409 }
  if (task.risk === 'red' && by.role !== 'admin') return { ok: false, error: 'Only an admin can decide on red (money) work.', status: 403 }
  const note = typeof noteRaw === 'string' ? noteRaw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, NOTE_MAX) : ''
  const base = { officeId: mission.officeId, missionId: mission.id, taskId: task.id, at: now }
  if (action === 'approve') {
    return { ok: true, task: { ...task, status: 'done', doneAt: now, decidedBy: by.email }, events: [{ ...base, from: YOU, to: task.agentId, kind: 'approved', body: say.approved(task.title) }] }
  }
  if (!note) return { ok: false, error: 'Add a short note so the agent knows what to change.', status: 400 }
  return {
    ok: true,
    task: { ...task, status: 'working', startedAt: now, reviewAt: undefined, output: undefined, source: undefined, reviewNote: undefined, draftClaimedAt: undefined, feedback: note, revisions: task.revisions + 1, decidedBy: by.email },
    events: [{ ...base, from: YOU, to: task.agentId, kind: 'sentback', body: say.sentBack(task.title, note) }, { ...base, from: task.agentId, kind: 'start', body: say.redo(task.title) }],
  }
}

// ── Scoreboard ──────────────────────────────────────────────────────────────
export const XP_FOR: Record<Risk, number> = { green: 10, amber: 20, red: 30 }
export const XP_REVIEW = 4
export const XP_MISSION = 15
export const LEVELS = [0, 30, 80, 150, 250, 400, 600, 850, 1150, 1500]
export const LEVEL_NAME = ['Rookie', 'Operator', 'Specialist', 'Senior', 'Lead', 'Principal', 'Expert', 'Master', 'Legend', 'Legend']
export const taskXp = (risk: Risk, revisions: number) => Math.max(5, XP_FOR[risk] - 5 * revisions)
export function levelOf(xp: number) {
  let i = 0
  while (i + 1 < LEVELS.length && xp >= LEVELS[i + 1]) i++
  const floor = LEVELS[i]; const next = LEVELS[i + 1]
  return { level: i + 1, name: LEVEL_NAME[i], xp, floor, next: next ?? null, progress: next ? (xp - floor) / (next - floor) : 1 }
}
/** Consecutive days (in the given list of YYYY-MM-DD, any order) ending today or yesterday. */
export function streak(days: string[], today: string): number {
  const set = new Set(days)
  const d = new Date(today + 'T12:00:00Z')
  const key = (x: Date) => x.toISOString().slice(0, 10)
  if (!set.has(key(d))) { d.setUTCDate(d.getUTCDate() - 1); if (!set.has(key(d))) return 0 }
  let n = 0
  while (set.has(key(d))) { n++; d.setUTCDate(d.getUTCDate() - 1) }
  return n
}
