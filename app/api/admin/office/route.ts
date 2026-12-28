import { NextRequest, NextResponse, after } from 'next/server'
import { randomBytes } from 'crypto'
import { ADMIN_COOKIE, verifySession } from '@/lib/auth'
import { teamDbConfigured } from '@/lib/team/db'
import { officeById } from '@/lib/office/roster'
import { processMemoryStore, type Store } from '@/lib/office/store'
import { pgStore } from '@/lib/office/store-pg'
import { withOfficeDb } from '@/lib/office/db'
import { cancelMission, createMission, decideTask, giveUpDraft, snapshot, tick, type DraftJob } from '@/lib/office/service'
import { draftingConfigured, writeDraft } from '@/lib/office/draft'
import type { Mode } from '@/lib/office/engine'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const store = (): Store => (teamDbConfigured() ? pgStore() : processMemoryStore())
const mode = (): Mode => (draftingConfigured() ? 'drafting' : 'rehearsal')
const newId = (p: string) => `${p}_${randomBytes(9).toString('base64url')}`
const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

function draftLater(jobs: DraftJob[]) {
  if (!jobs.length) return
  after(() => withOfficeDb(async () => {
    const s = store()
    await Promise.all(jobs.map(async (j) => {
      try {
        const text = await writeDraft(j)
        if (text) await s.saveDraft(j.taskId, text)
        else await giveUpDraft(s, j.officeId, j.taskId, Date.now())
      } catch (e) { console.warn('[office] draft job failed', e instanceof Error ? e.message : e) }
    }))
  }))
}

export async function GET(req: NextRequest) {
  const who = await verifySession(req.cookies.get(ADMIN_COOKIE)?.value)
  if (!who) return fail('unauthorized', 401)
  if (who.role !== 'admin') return fail('The agent office is for the owner only.', 403)
  const officeId = req.nextUrl.searchParams.get('office') ?? ''
  if (!officeById(officeId)) return fail('Unknown office.', 400)
  try {
    return await withOfficeDb(async () => {
      const s = store(); const now = Date.now()
      draftLater(await tick(s, officeId, now))
      return NextResponse.json(await snapshot(s, officeId, mode(), now), { headers: { 'cache-control': 'no-store' } })
    })
  } catch (e) { console.error('[office] read failed', e instanceof Error ? e.message : e); return fail('The office could not be loaded. Try again in a moment.', 500) }
}

export async function POST(req: NextRequest) {
  const who = await verifySession(req.cookies.get(ADMIN_COOKIE)?.value)
  if (!who) return fail('unauthorized', 401)
  if (who.role !== 'admin') return fail('The agent office is for the owner only.', 403)
  const b = await req.json().catch(() => null)
  if (!b || typeof b !== 'object') return fail('Bad request.', 400)
  const by = { email: who.email, role: who.role }
  try {
    return await withOfficeDb(async () => {
    const s = store(); const now = Date.now()
    const r = b.action === 'mission' ? await createMission(s, { officeId: b.officeId, goal: b.goal, agentId: b.agentId, by, mode: mode(), now, newId })
      : b.action === 'approve' || b.action === 'sendback' ? await decideTask(s, { officeId: b.officeId, taskId: b.taskId, action: b.action, note: b.note, by, now })
      : b.action === 'cancel' ? await cancelMission(s, { officeId: b.officeId, missionId: b.missionId, by, now })
      : ({ ok: false, error: 'Unknown action.', status: 400 } as const)
    if (!r.ok) return fail(r.error, r.status)
    draftLater(await tick(s, b.officeId, now))
    return NextResponse.json({ ...r, snapshot: await snapshot(s, b.officeId, mode(), now) })
    })
  } catch (e) { console.error('[office] write failed', e instanceof Error ? e.message : e); return fail('That did not go through. Try again in a moment.', 500) }
}
