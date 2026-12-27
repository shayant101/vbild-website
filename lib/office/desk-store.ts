import { teamDbConfigured } from '@/lib/team/db'
import { officeDb as db } from './db'
import type { Contact, DeskStore, InboxItem, KeyInfo } from './frontdesk'

type Row = Record<string, unknown>
const ms = (v: unknown) => (v ? new Date(v as string).getTime() : undefined)
const dt = (v?: number) => (v ? new Date(v) : null)
const s = (v: unknown) => (v == null ? undefined : String(v))
const toContact = (r: Row): Contact => ({ id: r.id as string, officeId: r.office_id as string, name: r.name as string, phone: s(r.phone), email: s(r.email), note: s(r.note), createdAt: ms(r.created_at)! })
const toItem = (r: Row): InboxItem => ({
  id: r.id as string, channel: r.channel as InboxItem['channel'], from: r.from_addr as string, fromName: s(r.from_name), contactId: s(r.contact_id), officeId: s(r.office_id), body: r.body as string, externalId: s(r.external_id), keyId: s(r.key_id),
  status: r.status as InboxItem['status'], kind: s(r.kind), suggested: s(r.suggested), viaHead: Boolean(r.via_head), routedTo: s(r.routed_to), routedBy: s(r.routed_by), missionId: s(r.mission_id), heldReason: s(r.held_reason), receivedAt: ms(r.received_at)!, routedAt: ms(r.routed_at),
})
const toKey = (r: Row): KeyInfo => ({ id: r.id as string, label: r.label as string, createdAt: ms(r.created_at)!, lastUsedAt: ms(r.last_used_at), revokedAt: ms(r.revoked_at) })

export function pgDesk(): DeskStore {
  const q = db()
  return {
    async contacts() { return ((await q`select * from scan.office_contacts order by office_id, name limit 500`) as Row[]).map(toContact) },
    async addContact(c) {
      const r = await q`insert into scan.office_contacts (id, office_id, name, phone, email, note, created_at) values (${c.id}, ${c.officeId}, ${c.name}, ${c.phone ?? null}, ${c.email ?? null}, ${c.note ?? null}, ${dt(c.createdAt)}) on conflict do nothing returning id`
      return r.length ? 'ok' : 'duplicate'
    },
    async removeContact(id) { await q`delete from scan.office_contacts where id = ${id}` },
    async addMessage(m) {
      const r = await q`insert into scan.office_inbox (id, channel, from_addr, from_name, contact_id, office_id, body, external_id, key_id, status, kind, suggested, via_head, held_reason, received_at)
        values (${m.id}, ${m.channel}, ${m.from}, ${m.fromName ?? null}, ${m.contactId ?? null}, ${m.officeId ?? null}, ${m.body}, ${m.externalId ?? null}, ${m.keyId ?? null}, ${m.status}, ${m.kind ?? null}, ${m.suggested ?? null}, ${m.viaHead}, ${m.heldReason ?? null}, ${dt(m.receivedAt)})
        on conflict do nothing returning id`
      return r.length > 0
    },
    async getMessage(id) { const r = (await q`select * from scan.office_inbox where id = ${id}`) as Row[]; return r[0] ? toItem(r[0]) : undefined },
    async saveMessage(m) {
      await q`update scan.office_inbox set from_name = ${m.fromName ?? null}, contact_id = ${m.contactId ?? null}, office_id = ${m.officeId ?? null}, status = ${m.status}, kind = ${m.kind ?? null}, suggested = ${m.suggested ?? null}, via_head = ${m.viaHead},
        routed_to = ${m.routedTo ?? null}, routed_by = ${m.routedBy ?? null}, mission_id = ${m.missionId ?? null}, held_reason = ${m.heldReason ?? null}, routed_at = ${dt(m.routedAt)} where id = ${m.id}`
    },
    async claimMessage(id) { return (await q`update scan.office_inbox set status = 'routed' where id = ${id} and status = 'new' returning id`).length > 0 },
    async unclaimMessage(id) { await q`update scan.office_inbox set status = 'new' where id = ${id} and status = 'routed' and mission_id is null` },
    async inbox(limit) { return ((await q`select * from scan.office_inbox order by (status = 'new') desc, received_at desc limit ${limit}`) as Row[]).map(toItem) },
    async recentCount(keyId, since) { const r = (await q`select count(*)::int as n from scan.office_inbox where key_id = ${keyId} and received_at > ${dt(since)}`) as Row[]; return Number(r[0]?.n ?? 0) },
    async keys() { return ((await q`select id, label, created_at, last_used_at, revoked_at from scan.office_keys order by created_at desc limit 50`) as Row[]).map(toKey) },
    async addKey(k) { await q`insert into scan.office_keys (id, label, hash, created_at) values (${k.id}, ${k.label}, ${k.hash}, ${dt(k.createdAt)})` },
    async revokeKey(id, at) { await q`update scan.office_keys set revoked_at = ${dt(at)} where id = ${id} and revoked_at is null` },
    async keyByHash(hash, at) { const r = (await q`update scan.office_keys set last_used_at = ${dt(at)} where hash = ${hash} and revoked_at is null returning id, label, created_at, last_used_at, revoked_at`) as Row[]; return r[0] ? toKey(r[0]) : undefined },
    async setting(key) { const r = (await q`select value from scan.office_settings where key = ${key}`) as Row[]; return s(r[0]?.value) },
    async setSetting(key, value) { await q`insert into scan.office_settings (key, value) values (${key}, ${value}) on conflict (key) do update set value = excluded.value, updated_at = now()` },
  }
}

type Mem = { contacts: Contact[]; inbox: InboxItem[]; keys: (KeyInfo & { hash: string })[]; settings: Record<string, string> }
export function memoryDesk(shared?: Mem): DeskStore {
  const m: Mem = shared ?? { contacts: [], inbox: [], keys: [], settings: {} }
  const c = <T,>(x: T): T => JSON.parse(JSON.stringify(x))
  return {
    async contacts() { return c(m.contacts) },
    async addContact(x) { if (m.contacts.some((y) => (x.phone && y.phone === x.phone) || (x.email && y.email === x.email))) return 'duplicate'; m.contacts.push(c(x)); return 'ok' },
    async removeContact(id) { m.contacts = m.contacts.filter((x) => x.id !== id) },
    async addMessage(x) { if (x.externalId && m.inbox.some((y) => y.externalId === x.externalId)) return false; m.inbox.push(c(x)); return true },
    async getMessage(id) { const x = m.inbox.find((y) => y.id === id); return x && c(x) },
    async saveMessage(x) { const i = m.inbox.findIndex((y) => y.id === x.id); if (i >= 0) m.inbox[i] = c(x) },
    async claimMessage(id) { const x = m.inbox.find((y) => y.id === id); if (!x || x.status !== 'new') return false; x.status = 'routed'; return true },
    async unclaimMessage(id) { const x = m.inbox.find((y) => y.id === id); if (x && x.status === 'routed' && !x.missionId) x.status = 'new' },
    async inbox(limit) { return c([...m.inbox].sort((a, b) => Number(b.status === 'new') - Number(a.status === 'new') || b.receivedAt - a.receivedAt).slice(0, limit)) },
    async recentCount(keyId, since) { return m.inbox.filter((x) => x.keyId === keyId && x.receivedAt > since).length },
    async keys() { return m.keys.map((k) => ({ id: k.id, label: k.label, createdAt: k.createdAt, lastUsedAt: k.lastUsedAt, revokedAt: k.revokedAt })) },
    async addKey(k) { m.keys.unshift({ id: k.id, label: k.label, hash: k.hash, createdAt: k.createdAt }) },
    async revokeKey(id, at) { const k = m.keys.find((x) => x.id === id); if (k && !k.revokedAt) k.revokedAt = at },
    async keyByHash(hash, at) { const k = m.keys.find((x) => x.hash === hash && !x.revokedAt); if (!k) return undefined; k.lastUsedAt = at; return { id: k.id, label: k.label, createdAt: k.createdAt, lastUsedAt: k.lastUsedAt, revokedAt: k.revokedAt } },
    async setting(key) { return m.settings[key] },
    async setSetting(key, value) { m.settings[key] = value },
  }
}
export function deskStore(): DeskStore {
  if (teamDbConfigured()) return pgDesk()
  const g = globalThis as unknown as { __officeDesk?: Mem }
  if (!g.__officeDesk) g.__officeDesk = { contacts: [], inbox: [], keys: [], settings: {} }
  return memoryDesk(g.__officeDesk)
}
