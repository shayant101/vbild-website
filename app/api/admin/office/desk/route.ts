import { NextRequest, NextResponse } from 'next/server'
import { randomBytes } from 'crypto'
import { ADMIN_COOKIE, verifySession } from '@/lib/auth'
import { teamDbConfigured } from '@/lib/team/db'
import { processMemoryStore } from '@/lib/office/store'
import { pgStore } from '@/lib/office/store-pg'
import { deskStore } from '@/lib/office/desk-store'
import { withOfficeDb } from '@/lib/office/db'
import { dismiss, hashKey, linkSender, receive, route, saveContact } from '@/lib/office/frontdesk'
import { draftingConfigured } from '@/lib/office/draft'

export const dynamic = 'force-dynamic'
const fail = (error: string, status: number) => NextResponse.json({ error }, { status })
const newId = (p: string) => `${p}_${randomBytes(9).toString('base64url')}`
const store = () => (teamDbConfigured() ? pgStore() : processMemoryStore())
const mode = () => (draftingConfigured() ? 'drafting' as const : 'rehearsal' as const)

async function owner(req: NextRequest) {
  const who = await verifySession(req.cookies.get(ADMIN_COOKIE)?.value)
  if (!who) return { res: fail('unauthorized', 401) }
  if (who.role !== 'admin') return { res: fail('The agent office is for the owner only.', 403) }
  return { who }
}
async function view() {
  const d = deskStore()
  const [inbox, contacts, keys, auto] = await Promise.all([d.inbox(40), d.contacts(), d.keys(), d.setting('auto_route')])
  return { inbox, contacts, keys, autoRoute: auto !== 'off' }
}

export async function GET(req: NextRequest) {
  const a = await owner(req); if (a.res) return a.res
  try { return await withOfficeDb(async () => NextResponse.json(await view(), { headers: { 'cache-control': 'no-store' } })) }
  catch (e) { console.error('[office] desk read failed', e instanceof Error ? e.message : e); return fail('The front desk could not be loaded.', 500) }
}

export async function POST(req: NextRequest) {
  const a = await owner(req); if (a.res) return a.res
  const b = await req.json().catch(() => null)
  if (!b || typeof b !== 'object') return fail('Bad request.', 400)
  const now = Date.now(); const by = a.who!.email
  try {
    return await withOfficeDb(async () => {
    const d = deskStore()
    let extra: Record<string, unknown> = {}
    let r: { ok: true } | { ok: false; error: string; status: number }
    switch (b.action) {
      case 'log': r = await receive(d, store(), { channel: 'manual', from: b.from, name: b.name, body: b.body }, { now, newId, mode: mode() }); break
      case 'route': r = await route(d, store(), { id: b.id, agentId: b.agentId, officeId: b.officeId, by, now, newId, mode: mode() }); break
      case 'dismiss': r = await dismiss(d, b.id); break
      case 'link': r = await linkSender(d, { id: b.id, officeId: b.officeId, name: b.name, now, newId }); break
      case 'contact': r = await saveContact(d, { officeId: b.officeId, name: b.name, address: b.address, note: b.note, now, newId }); break
      case 'uncontact': if (typeof b.id !== 'string') return fail('Unknown contact.', 400); await d.removeContact(b.id); r = { ok: true }; break
      case 'auto': await d.setSetting('auto_route', b.on === false ? 'off' : 'on'); r = { ok: true }; break
      case 'key': {
        const label = typeof b.label === 'string' ? b.label.trim().slice(0, 60) : ''
        if (!label) return fail('Name the line (for example: Odyssey text line).', 400)
        if ((await d.keys()).filter((k) => !k.revokedAt).length >= 10) return fail('Ten lines is the limit. Turn one off first.', 409)
        const secret = randomBytes(24).toString('base64url')
        await d.addKey({ id: newId('ky'), label, hash: hashKey(secret), createdAt: now })
        extra = { secret }; r = { ok: true }; break
      }
      case 'unkey': if (typeof b.id !== 'string') return fail('Unknown line.', 400); await d.revokeKey(b.id, now); r = { ok: true }; break
      default: return fail('Unknown action.', 400)
    }
    if (!r.ok) return fail(r.error, r.status)
    return NextResponse.json({ ok: true, ...extra, desk: await view() })
    })
  } catch (e) { console.error('[office] desk write failed', e instanceof Error ? e.message : e); return fail('That did not go through. Try again in a moment.', 500) }
}
