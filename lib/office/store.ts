/**
 * Storage for the office. Two implementations with one shape:
 *   - Postgres (scan.office_* tables) when SCAN_DATABASE_URL is set
 *   - in-memory, for local runs and tests (lost on restart; the UI says so)
 *
 * Every change goes through tx(): the office is locked, the active missions are loaded,
 * the caller decides what changes, and it is written in one go. Two browser tabs polling
 * at once therefore cannot move the same task twice.
 */
import type { Mission, OfficeEvent, Task } from './engine'

export type Active = { missions: Mission[]; tasks: Task[] }
export type Write<T> = { result: T; missions?: Mission[]; tasks?: Task[]; events?: OfficeEvent[]; insert?: { mission: Mission; tasks: Task[] } }
export type MissionLite = Pick<Mission, 'id' | 'officeId' | 'status' | 'doneAt'>
export type TaskLite = Pick<Task, 'missionId' | 'officeId' | 'agentId' | 'status' | 'risk' | 'revisions' | 'doneAt'> & { reviewed: boolean; decided: boolean }

export interface Store {
  kind: 'db' | 'memory'
  tx<T>(officeId: string, fn: (a: Active) => Write<T>): Promise<T>
  /** Active missions plus the most recent finished ones, with their tasks and the latest chatter. */
  read(officeId: string, finished: number, events: number): Promise<{ missions: Mission[]; tasks: Task[]; events: OfficeEvent[] }>
  /** Slim rows for every office, for the scoreboard. */
  lite(): Promise<{ missions: MissionLite[]; tasks: TaskLite[] }>
  /** Store a model-written draft, only if the task is still being worked on and has no packet yet. */
  saveDraft(taskId: string, text: string): Promise<boolean>
}

type Mem = { missions: Map<string, Mission>; tasks: Map<string, Task>; events: OfficeEvent[]; seq: number; chain: Promise<unknown> }

export function memoryStore(shared?: Mem): Store {
  const m: Mem = shared ?? { missions: new Map(), tasks: new Map(), events: [], seq: 0, chain: Promise.resolve() }
  const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x))
  const run = <T,>(job: () => T): Promise<T> => { const p = m.chain.then(job, job); m.chain = p.catch(() => undefined); return p }
  return {
    kind: 'memory',
    tx: (officeId, fn) => run(() => {
      const missions = [...m.missions.values()].filter((x) => x.officeId === officeId && x.status === 'active')
      const ids = new Set(missions.map((x) => x.id))
      const w = fn(clone({ missions, tasks: [...m.tasks.values()].filter((t) => ids.has(t.missionId)) }))
      if (w.insert) { m.missions.set(w.insert.mission.id, clone(w.insert.mission)); for (const t of w.insert.tasks) m.tasks.set(t.id, clone(t)) }
      for (const x of w.missions ?? []) m.missions.set(x.id, clone(x))
      for (const t of w.tasks ?? []) m.tasks.set(t.id, clone(t))
      for (const e of w.events ?? []) m.events.push({ ...clone(e), id: ++m.seq })
      return w.result
    }),
    read: (officeId, finished, events) => run(() => {
      const mine = [...m.missions.values()].filter((x) => x.officeId === officeId)
      const active = mine.filter((x) => x.status === 'active').sort((a, b) => b.createdAt - a.createdAt)
      const past = mine.filter((x) => x.status !== 'active').sort((a, b) => (b.doneAt ?? b.createdAt) - (a.doneAt ?? a.createdAt)).slice(0, finished)
      const missions = [...active, ...past]
      const ids = new Set(missions.map((x) => x.id))
      return clone({ missions, tasks: [...m.tasks.values()].filter((t) => ids.has(t.missionId)), events: m.events.filter((e) => e.officeId === officeId).slice(-events) })
    }),
    lite: () => run(() => ({
      missions: [...m.missions.values()].map((x) => ({ id: x.id, officeId: x.officeId, status: x.status, doneAt: x.doneAt })),
      tasks: [...m.tasks.values()].map((t) => ({ missionId: t.missionId, officeId: t.officeId, agentId: t.agentId, status: t.status, risk: t.risk, revisions: t.revisions, doneAt: t.doneAt, reviewed: Boolean(t.reviewNote), decided: Boolean(t.decidedBy) })),
    })),
    saveDraft: (taskId, text) => run(() => {
      const t = m.tasks.get(taskId)
      if (!t || t.status !== 'working' || t.output) return false
      t.output = text; t.source = 'model'
      return true
    }),
  }
}

/** One memory store per server process, so local dev keeps its state between requests. */
export function processMemoryStore(): Store {
  const g = globalThis as unknown as { __officeMem?: Mem }
  if (!g.__officeMem) g.__officeMem = { missions: new Map(), tasks: new Map(), events: [], seq: 0, chain: Promise.resolve() }
  return memoryStore(g.__officeMem)
}
