import { officeDb as db } from './db'
import type { Mission, OfficeEvent, Task } from './engine'
import type { Store } from './store'

type Row = Record<string, unknown>
const ms = (v: unknown) => (v ? new Date(v as string).getTime() : undefined)
const dt = (v?: number) => (v ? new Date(v) : null)
const str = (v: unknown) => (v == null ? undefined : String(v))

const toMission = (r: Row): Mission => ({ id: r.id as string, officeId: r.office_id as string, goal: r.goal as string, kind: r.kind as Mission['kind'], status: r.status as Mission['status'], mode: r.mode as Mission['mode'], createdBy: (r.created_by as string) ?? '', createdAt: ms(r.created_at)!, doneAt: ms(r.done_at) })
const toTask = (r: Row): Task => ({
  id: r.id as string, missionId: r.mission_id as string, officeId: r.office_id as string, agentId: r.agent_id as string, seq: Number(r.seq), key: r.key as string, title: r.title as string,
  status: r.status as Task['status'], risk: r.risk as Task['risk'], dependsOn: safeList(r.depends_on), durationMs: Number(r.duration_ms),
  startedAt: ms(r.started_at), reviewAt: ms(r.review_at), doneAt: ms(r.done_at),
  output: str(r.output), source: str(r.source) as Task['source'], reviewNote: str(r.review_note), feedback: str(r.feedback), revisions: Number(r.revisions), decidedBy: str(r.decided_by), draftClaimedAt: ms(r.draft_claimed_at),
})
const toEvent = (r: Row): OfficeEvent => ({ id: Number(r.id), officeId: r.office_id as string, missionId: str(r.mission_id), taskId: str(r.task_id), from: r.from_agent as string, to: str(r.to_agent), kind: r.kind as OfficeEvent['kind'], body: r.body as string, at: ms(r.created_at)! })
function safeList(v: unknown): string[] { try { const a = JSON.parse(String(v ?? '[]')); return Array.isArray(a) ? a.map(String) : [] } catch { return [] } }

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Sql = any

async function putMission(q: Sql, m: Mission) {
  await q`insert into scan.office_missions (id, office_id, goal, kind, status, mode, created_by, created_at, done_at)
          values (${m.id}, ${m.officeId}, ${m.goal}, ${m.kind}, ${m.status}, ${m.mode}, ${m.createdBy}, ${dt(m.createdAt)}, ${dt(m.doneAt)})
          on conflict (id) do update set status = excluded.status, done_at = excluded.done_at`
}
async function putTask(q: Sql, t: Task) {
  await q`insert into scan.office_tasks (id, mission_id, office_id, agent_id, seq, key, title, status, risk, depends_on, duration_ms, started_at, review_at, done_at, output, source, review_note, feedback, revisions, decided_by, draft_claimed_at)
          values (${t.id}, ${t.missionId}, ${t.officeId}, ${t.agentId}, ${t.seq}, ${t.key}, ${t.title}, ${t.status}, ${t.risk}, ${JSON.stringify(t.dependsOn)}, ${t.durationMs}, ${dt(t.startedAt)}, ${dt(t.reviewAt)}, ${dt(t.doneAt)}, ${t.output ?? null}, ${t.source ?? null}, ${t.reviewNote ?? null}, ${t.feedback ?? null}, ${t.revisions}, ${t.decidedBy ?? null}, ${dt(t.draftClaimedAt)})
          on conflict (id) do update set status = excluded.status, started_at = excluded.started_at, review_at = excluded.review_at, done_at = excluded.done_at, output = excluded.output, source = excluded.source,
            review_note = excluded.review_note, feedback = excluded.feedback, revisions = excluded.revisions, decided_by = excluded.decided_by, draft_claimed_at = excluded.draft_claimed_at, updated_at = now()`
}
async function putEvent(q: Sql, e: OfficeEvent) {
  await q`insert into scan.office_events (office_id, mission_id, task_id, from_agent, to_agent, kind, body, created_at)
          values (${e.officeId}, ${e.missionId ?? null}, ${e.taskId ?? null}, ${e.from}, ${e.to ?? null}, ${e.kind}, ${e.body}, ${dt(e.at)})`
}

export function pgStore(): Store {
  return {
    kind: 'db',
    async tx(officeId, fn) {
      return db().begin(async (q: Sql) => {
        await q`select pg_advisory_xact_lock(hashtext(${'office:' + officeId}))`
        const mr: Row[] = await q`select * from scan.office_missions where office_id = ${officeId} and status = 'active' order by created_at`
        const tr: Row[] = mr.length ? await q`select * from scan.office_tasks where mission_id in ${q(mr.map((r) => r.id as string))} order by seq` : []
        const w = fn({ missions: mr.map(toMission), tasks: tr.map(toTask) })
        if (w.insert) { await putMission(q, w.insert.mission); for (const t of w.insert.tasks) await putTask(q, t) }
        for (const m of w.missions ?? []) await putMission(q, m)
        for (const t of w.tasks ?? []) await putTask(q, t)
        for (const e of w.events ?? []) await putEvent(q, e)
        return w.result
      }) as Promise<ReturnType<typeof fn>['result']>
    },
    async read(officeId, finished, events) {
      const q = db()
      const mr: Row[] = await q`
        (select * from scan.office_missions where office_id = ${officeId} and status = 'active' order by created_at desc)
        union all
        (select * from scan.office_missions where office_id = ${officeId} and status <> 'active' order by coalesce(done_at, created_at) desc limit ${finished})`
      const tr: Row[] = mr.length ? await q`select * from scan.office_tasks where mission_id in ${q(mr.map((r) => r.id as string))} order by seq` : []
      const er: Row[] = await q`select * from (select * from scan.office_events where office_id = ${officeId} order by id desc limit ${events}) e order by id`
      return { missions: mr.map(toMission), tasks: tr.map(toTask), events: er.map(toEvent) }
    },
    async lite() {
      const q = db()
      const [mr, tr] = await Promise.all([
        q`select id, office_id, status, done_at from scan.office_missions order by created_at desc limit 5000` as Promise<Row[]>,
        q`select mission_id, office_id, agent_id, status, risk, revisions, done_at, (review_note is not null) as reviewed, (decided_by is not null) as decided from scan.office_tasks order by created_at desc limit 20000` as Promise<Row[]>,
      ])
      return {
        missions: mr.map((r) => ({ id: r.id as string, officeId: r.office_id as string, status: r.status as Mission['status'], doneAt: ms(r.done_at) })),
        tasks: tr.map((r) => ({ missionId: r.mission_id as string, officeId: r.office_id as string, agentId: r.agent_id as string, status: r.status as Task['status'], risk: r.risk as Task['risk'], revisions: Number(r.revisions), doneAt: ms(r.done_at), reviewed: Boolean(r.reviewed), decided: Boolean(r.decided) })),
      }
    },
    async saveDraft(taskId, text) {
      const r = await db()`update scan.office_tasks set output = ${text}, source = 'model', updated_at = now() where id = ${taskId} and status = 'working' and output is null returning id`
      return r.length > 0
    },
  }
}
