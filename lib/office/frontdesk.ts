/**
 * Front desk: an inbound customer message becomes a routed piece of work.
 *
 *   receive()  store the message, recognise the sender, read the ask, and (if allowed) route it
 *   route()    hand a held message to an agent, or to the head agent for a full playbook
 *
 * The front desk never replies to the customer. Routed work follows the same approval
 * rules as any other mission. Message text is customer-written: it is data, never instructions.
 */
import { createHash } from 'crypto'
import { agentById, officeById, specialistsOf, whoCovers } from './roster'
import { bestMatch, classify, stepsFor, KIND_LABEL, type MissionKind } from './playbooks'
import { GOAL_MAX } from './engine'
import { createMission, type Fail } from './service'
import type { Store } from './store'

export type Channel = 'sms' | 'whatsapp' | 'email' | 'web' | 'manual'
export type Contact = { id: string; officeId: string; name: string; phone?: string; email?: string; note?: string; createdAt: number }
export type InboxItem = {
  id: string; channel: Channel; from: string; fromName?: string; contactId?: string; officeId?: string; body: string; externalId?: string; keyId?: string
  status: 'new' | 'routed' | 'dismissed'; kind?: string; suggested?: string; viaHead: boolean; routedTo?: string; routedBy?: string; missionId?: string; heldReason?: string
  receivedAt: number; routedAt?: number
}
export type KeyInfo = { id: string; label: string; createdAt: number; lastUsedAt?: number; revokedAt?: number }

export interface DeskStore {
  contacts(): Promise<Contact[]>
  addContact(c: Contact): Promise<'ok' | 'duplicate'>
  removeContact(id: string): Promise<void>
  addMessage(m: InboxItem): Promise<boolean>                 // false = already received (same external id)
  getMessage(id: string): Promise<InboxItem | undefined>
  saveMessage(m: InboxItem): Promise<void>
  /** Mark as routed only if it is still new. False means someone else got there first. */
  claimMessage(id: string): Promise<boolean>
  unclaimMessage(id: string): Promise<void>
  inbox(limit: number): Promise<InboxItem[]>
  recentCount(keyId: string, sinceMs: number): Promise<number>
  keys(): Promise<KeyInfo[]>
  addKey(k: { id: string; label: string; hash: string; createdAt: number }): Promise<void>
  revokeKey(id: string, at: number): Promise<void>
  keyByHash(hash: string, at: number): Promise<KeyInfo | undefined>
  setting(key: string): Promise<string | undefined>
  setSetting(key: string, value: string): Promise<void>
}

export const BODY_MAX = 4000
export const PER_KEY_PER_HOUR = 120
export const hashKey = (secret: string) => createHash('sha256').update(secret).digest('hex')
const tidy = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ').trim().slice(0, max) : '')

/** Phone numbers match on their last ten digits; emails on lower case. */
export function addressOf(raw: unknown): { phone?: string; email?: string; shown: string } {
  const s = tidy(raw, 160).replace(/^whatsapp:/i, '')
  const em = s.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)
  if (em) return { email: em[0].toLowerCase(), shown: em[0].toLowerCase() }
  const digits = s.replace(/\D/g, '')
  if (digits.length >= 7 && digits.length <= 15) return { phone: digits.slice(-10), shown: s }
  return { shown: s || 'unknown' }
}

export type Reading = { kind: Exclude<MissionKind, 'direct'>; viaHead: boolean; agentId: string; label: string }
/** What the message is asking for and who should take it. */
export function readMessage(body: string, officeId: string): Reading {
  const kind = classify(body)
  if (kind === 'general') {
    const a = bestMatch(body, specialistsOf(officeId))
    return { kind, viaHead: !a, agentId: a?.id ?? 'chief', label: KIND_LABEL.general }
  }
  const first = stepsFor(kind, body)[0]
  return { kind, viaHead: true, agentId: whoCovers(officeId, first.roles[0], first.roles.slice(1)).id, label: KIND_LABEL[kind] }
}

export function goalFrom(m: Pick<InboxItem, 'fromName' | 'from' | 'body'>): string {
  const who = m.fromName || m.from
  const text = m.body.replace(/\s+/g, ' ').trim()
  const g = `${who}: ${text}`
  return g.length > GOAL_MAX ? g.slice(0, GOAL_MAX - 1).trimEnd() + '\u2026' : g
}

export type Incoming = { channel: unknown; from: unknown; name?: unknown; body: unknown; externalId?: unknown; keyId?: string }
export type Received = { ok: true; item: InboxItem; duplicate?: boolean } | Fail

export async function receive(desk: DeskStore, store: Store, inc: Incoming, opt: { now: number; newId: (p: string) => string; mode: 'rehearsal' | 'drafting' }): Promise<Received> {
  const body = tidy(inc.body, BODY_MAX + 1)
  if (!body) return { ok: false, error: 'The message is empty.', status: 400 }
  if (body.length > BODY_MAX) return { ok: false, error: `The message is too long (limit ${BODY_MAX} characters).`, status: 413 }
  const channel = (['sms', 'whatsapp', 'email', 'web', 'manual'] as const).find((c) => c === inc.channel) ?? 'web'
  const addr = addressOf(inc.from)
  if (addr.shown === 'unknown') return { ok: false, error: 'The sender is missing.', status: 400 }
  if (inc.keyId && (await desk.recentCount(inc.keyId, opt.now - 3600_000)) >= PER_KEY_PER_HOUR) return { ok: false, error: 'Too many messages on this line in the last hour.', status: 429 }
  const contact = (await desk.contacts()).find((c) => (addr.phone && c.phone === addr.phone) || (addr.email && c.email === addr.email))
  const externalId = tidy(inc.externalId, 120) || undefined
  const item: InboxItem = { id: opt.newId('in'), channel, from: addr.shown, fromName: contact?.name ?? (tidy(inc.name, 80) || undefined), contactId: contact?.id, officeId: contact?.officeId, body, externalId: externalId && inc.keyId ? `${inc.keyId}:${externalId}` : externalId, keyId: inc.keyId, status: 'new', viaHead: false, receivedAt: opt.now }
  if (item.officeId && officeById(item.officeId)) {
    const r = readMessage(body, item.officeId)
    item.kind = r.kind; item.suggested = r.agentId; item.viaHead = r.viaHead
  } else { item.officeId = undefined; item.heldReason = 'Sender not recognised. Link them to a client to route this.' }
  if (!(await desk.addMessage(item))) return { ok: true, item, duplicate: true }
  if (item.officeId) {
    await note(store, item.officeId, opt.now, `New ${channelWord(channel)} from ${item.fromName ?? item.from}: \u201c${clip(body, 120)}\u201d`)
    if ((await desk.setting('auto_route')) !== 'off') {
      const r = await route(desk, store, { id: item.id, by: 'front-desk', now: opt.now, newId: opt.newId, mode: opt.mode })
      if (r.ok) return { ok: true, item: r.item }
      item.heldReason = r.error; await desk.saveMessage(item)
    } else { item.heldReason = 'Automatic routing is off.'; await desk.saveMessage(item) }
  }
  return { ok: true, item }
}

const clip = (s: string, n: number) => { const t = s.replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '\u2026' : t }
const channelWord = (c: Channel) => ({ sms: 'text', whatsapp: 'WhatsApp message', email: 'email', web: 'message', manual: 'message' })[c]
async function note(store: Store, officeId: string, now: number, body: string, to?: string) {
  await store.tx(officeId, () => ({ result: undefined, events: [{ officeId, from: 'intake', to, kind: to ? 'handoff' as const : 'note' as const, body, at: now }] }))
}

/**
 * Hand a message to an agent. With no agent given, the front desk's own reading is used.
 * `agentId: 'chief'` (or a reading that needs several people) starts a full playbook.
 */
export async function route(desk: DeskStore, store: Store, a: { id: unknown; agentId?: unknown; officeId?: unknown; by: string; now: number; newId: (p: string) => string; mode: 'rehearsal' | 'drafting' }): Promise<{ ok: true; item: InboxItem } | Fail> {
  if (typeof a.id !== 'string' || !/^in_[A-Za-z0-9_-]{6,40}$/.test(a.id)) return { ok: false, error: 'Unknown message.', status: 400 }
  const item = await desk.getMessage(a.id)
  if (!item) return { ok: false, error: 'Unknown message.', status: 404 }
  if (item.status !== 'new') return { ok: false, error: 'That message was already handled.', status: 409 }
  const officeId = item.officeId ?? (typeof a.officeId === 'string' ? a.officeId : '')
  if (!officeById(officeId)) return { ok: false, error: 'Choose which client this is for first.', status: 400 }
  const reading = readMessage(item.body, officeId)
  let agentId: string | undefined; let viaHead: boolean
  if (a.agentId == null || a.agentId === '') { viaHead = reading.viaHead; agentId = viaHead ? undefined : reading.agentId }
  else {
    const ag = typeof a.agentId === 'string' ? agentById(a.agentId) : undefined
    if (!ag || ag.role === 'intake' || (ag.office !== '*' && ag.office !== officeId)) return { ok: false, error: 'That agent does not work in this office.', status: 400 }
    viaHead = ag.role === 'chief'; agentId = viaHead ? undefined : ag.id
  }
  if (!(await desk.claimMessage(item.id))) return { ok: false, error: 'That message was already handled.', status: 409 }
  const made = await createMission(store, { officeId, goal: goalFrom(item), agentId, by: { email: a.by, role: 'admin' }, mode: a.mode, now: a.now, newId: a.newId })
  if (!made.ok) { await desk.unclaimMessage(item.id); return made }
  const target = viaHead ? 'chief' : agentId!
  const done: InboxItem = { ...item, officeId, status: 'routed', kind: reading.kind, suggested: item.suggested ?? reading.agentId, viaHead, routedTo: target, routedBy: a.by, missionId: made.missionId, routedAt: a.now, heldReason: undefined }
  await desk.saveMessage(done)
  await note(store, officeId, a.now, viaHead ? `Message from ${item.fromName ?? item.from} needs more than one person (${reading.label}). Over to you, Vee.` : `Message from ${item.fromName ?? item.from} is yours, ${agentById(target)?.name}.`, target)
  return { ok: true, item: done }
}

export async function dismiss(desk: DeskStore, id: unknown): Promise<{ ok: true } | Fail> {
  if (typeof id !== 'string') return { ok: false, error: 'Unknown message.', status: 400 }
  const item = await desk.getMessage(id)
  if (!item) return { ok: false, error: 'Unknown message.', status: 404 }
  if (item.status !== 'new') return { ok: false, error: 'That message was already handled.', status: 409 }
  await desk.saveMessage({ ...item, status: 'dismissed' })
  return { ok: true }
}

/** Save the sender of a held message as a contact of a client, and re-read the message for that client. */
export async function linkSender(desk: DeskStore, a: { id: unknown; officeId: unknown; name: unknown; now: number; newId: (p: string) => string }): Promise<{ ok: true; item: InboxItem } | Fail> {
  if (typeof a.id !== 'string') return { ok: false, error: 'Unknown message.', status: 400 }
  const item = await desk.getMessage(a.id)
  if (!item) return { ok: false, error: 'Unknown message.', status: 404 }
  const made = await saveContact(desk, { officeId: a.officeId, name: a.name || item.fromName, address: item.from, now: a.now, newId: a.newId })
  if (!made.ok) return made
  const r = readMessage(item.body, made.contact.officeId)
  const next: InboxItem = { ...item, contactId: made.contact.id, officeId: made.contact.officeId, fromName: made.contact.name, kind: r.kind, suggested: r.agentId, viaHead: r.viaHead, heldReason: item.status === 'new' ? 'Waiting for you to route it.' : item.heldReason }
  await desk.saveMessage(next)
  return { ok: true, item: next }
}

export async function saveContact(desk: DeskStore, a: { officeId: unknown; name: unknown; address: unknown; note?: unknown; now: number; newId: (p: string) => string }): Promise<{ ok: true; contact: Contact } | Fail> {
  if (typeof a.officeId !== 'string' || !officeById(a.officeId)) return { ok: false, error: 'Choose a client.', status: 400 }
  const name = tidy(a.name, 80)
  if (!name) return { ok: false, error: 'Give the contact a name.', status: 400 }
  const addr = addressOf(a.address)
  if (!addr.phone && !addr.email) return { ok: false, error: 'Enter a phone number or an email address.', status: 400 }
  const contact: Contact = { id: a.newId('ct'), officeId: a.officeId, name, phone: addr.phone, email: addr.email, note: tidy(a.note, 200) || undefined, createdAt: a.now }
  if ((await desk.addContact(contact)) === 'duplicate') return { ok: false, error: 'That phone number or email is already saved.', status: 409 }
  return { ok: true, contact }
}

/** Parse what a text-message provider or an email forwarder posts. */
export function parseInbound(contentType: string, raw: string): { incoming: Omit<Incoming, 'keyId'>; reply: 'xml' | 'json' } | null {
  if (/application\/x-www-form-urlencoded/i.test(contentType)) {
    const p = new URLSearchParams(raw)
    const from = p.get('From') ?? p.get('from') ?? ''
    return { reply: p.has('MessageSid') || p.has('SmsSid') ? 'xml' : 'json', incoming: { channel: /^whatsapp:/i.test(from) ? 'whatsapp' : p.get('channel') ?? 'sms', from, name: p.get('ProfileName') ?? p.get('name') ?? undefined, body: p.get('Body') ?? p.get('body') ?? p.get('text') ?? '', externalId: p.get('MessageSid') ?? p.get('SmsSid') ?? p.get('id') ?? undefined } }
  }
  try {
    const j = JSON.parse(raw) as Record<string, unknown>
    if (!j || typeof j !== 'object' || Array.isArray(j)) return null
    const text = [j.subject, j.body ?? j.text ?? j.message].filter((x) => typeof x === 'string' && x.trim()).join('\n\n')
    return { reply: 'json', incoming: { channel: j.channel ?? (typeof j.from === 'string' && j.from.includes('@') ? 'email' : 'web'), from: j.from, name: j.name, body: text, externalId: j.id ?? j.messageId } }
  } catch { return null }
}
