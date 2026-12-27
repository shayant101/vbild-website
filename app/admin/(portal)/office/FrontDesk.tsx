'use client'

import { useState } from 'react'
import type { Agent, Office } from '@/lib/office/roster'
import type { Contact, InboxItem, KeyInfo } from '@/lib/office/frontdesk'
import { KIND_LABEL, type MissionKind } from '@/lib/office/playbooks'

export type DeskView = { inbox: InboxItem[]; contacts: Contact[]; keys: KeyInfo[]; autoRoute: boolean }
type Post = (body: Record<string, unknown>, tag: string) => Promise<Record<string, unknown> | null>

const CH: Record<InboxItem['channel'], [string, string]> = { sms: ['💬', 'Text'], whatsapp: ['🟢', 'WhatsApp'], email: ['✉️', 'Email'], web: ['🌐', 'Web'], manual: ['✍️', 'Logged by you'] }
const when = (t: number, now: number) => { const s = Math.max(0, Math.round((now - t) / 1000)); return s < 45 ? 'just now' : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) }

export default function FrontDesk({ desk, office, offices, staff, allAgents, post, busy, now, onOpenMission }: { desk: DeskView | null; office: Office; offices: Office[]; staff: Agent[]; allAgents: Record<string, string>; post: Post; busy: string; now: number; onOpenMission: () => void }) {
  const [from, setFrom] = useState(''); const [body, setBody] = useState('')
  const [pick, setPick] = useState<Record<string, string>>({})
  const [linkOffice, setLinkOffice] = useState<Record<string, string>>({})
  const [linkName, setLinkName] = useState<Record<string, string>>({})
  const [cName, setCName] = useState(''); const [cAddr, setCAddr] = useState('')
  const [label, setLabel] = useState(''); const [secret, setSecret] = useState(''); const [copied, setCopied] = useState(false)
  const [open, setOpen] = useState<Record<string, boolean>>({})

  const mine = (desk?.inbox ?? []).filter((m) => !m.officeId || m.officeId === office.id)
  const waiting = mine.filter((m) => m.status === 'new')
  const elsewhere = (desk?.inbox ?? []).filter((m) => m.status === 'new' && m.officeId && m.officeId !== office.id).length
  const routable = staff.filter((a) => a.role !== 'intake' && a.role !== 'qa')
  const url = secret && typeof window !== 'undefined' ? `${window.location.origin}/api/office/inbound/${secret}` : ''

  return (
    <>
      <section className="card" id="of-desk">
        <div className="card-head"><h2>Front desk</h2><span className="muted">{waiting.length ? `${waiting.length} held for you` : 'Ivy reads every customer message'}</span></div>
        {!desk ? <p className="empty">Loading the front desk…</p> : mine.length === 0 ? <p className="empty">No messages for {office.name} yet. Log one below to see Ivy route it, or connect a text line or email under “Lines”.</p> : (
          <div className="of-inbox">
            {mine.slice(0, 12).map((m) => {
              const long = m.body.length > 180; const shown = open[m.id] || !long ? m.body : m.body.slice(0, 180) + '…'
              const sel = pick[m.id] ?? (m.viaHead || !m.suggested ? 'chief' : m.suggested)
              return (
                <article key={m.id} className={`of-msg ${m.status}${!m.officeId ? ' unknown' : ''}`}>
                  <header>
                    <span className="of-msg-ch" title={CH[m.channel][1]}>{CH[m.channel][0]}</span>
                    <span className="of-msg-who"><b>{m.fromName ?? m.from}</b><small>{m.fromName ? `${m.from} · ` : ''}{CH[m.channel][1]} · {when(m.receivedAt, now)}</small></span>
                    <span className={`status ${m.status === 'routed' ? 'done' : m.status === 'dismissed' ? 'internal' : 'doing'}`}>{m.status === 'routed' ? 'Routed' : m.status === 'dismissed' ? 'Dismissed' : 'Held'}</span>
                  </header>
                  <p className="of-msg-body">{shown}{long && <button type="button" className="of-link" onClick={() => setOpen((o) => ({ ...o, [m.id]: !o[m.id] }))}>{open[m.id] ? 'less' : 'more'}</button>}</p>
                  {m.status === 'routed' && <p className="of-msg-read">Ivy: {m.kind ? KIND_LABEL[m.kind as MissionKind] ?? m.kind : 'Task'} → <b>{m.routedTo === 'chief' ? 'Vee, who planned it across the team' : allAgents[m.routedTo ?? ''] ?? m.routedTo}</b>{m.routedBy && m.routedBy !== 'front-desk' ? ' (you routed it)' : ''}. <button type="button" className="of-link" onClick={onOpenMission}>See the mission</button></p>}
                  {m.status === 'new' && m.officeId && (
                    <>
                      <p className="of-msg-read">Ivy reads this as: <b>{m.kind ? KIND_LABEL[m.kind as MissionKind] ?? m.kind : 'Task'}</b>{m.heldReason ? ` · ${m.heldReason}` : ''}</p>
                      <div className="of-msg-actions">
                        <select value={sel} onChange={(e) => setPick((p) => ({ ...p, [m.id]: e.target.value }))} aria-label="Who should take this">
                          {routable.map((a) => <option key={a.id} value={a.id}>{a.role === 'chief' ? 'Vee: plan it across the team' : `${a.name} · ${a.title}`}{a.id === m.suggested && !m.viaHead ? ' (suggested)' : a.role === 'chief' && m.viaHead ? ' (suggested)' : ''}</option>)}
                        </select>
                        <button type="button" className="of-btn primary" disabled={busy === 'rt' + m.id} onClick={() => post({ action: 'route', id: m.id, agentId: sel }, 'rt' + m.id)}>{busy === 'rt' + m.id ? 'Routing…' : 'Route'}</button>
                        <button type="button" className="of-btn ghost" disabled={busy === 'dm' + m.id} onClick={() => post({ action: 'dismiss', id: m.id }, 'dm' + m.id)}>Dismiss</button>
                      </div>
                    </>
                  )}
                  {m.status === 'new' && !m.officeId && (
                    <>
                      <p className="of-msg-read warn">Ivy does not know this sender, so nothing was started. Tell her which client they belong to.</p>
                      <form className="of-msg-actions" onSubmit={(e) => { e.preventDefault(); post({ action: 'link', id: m.id, officeId: linkOffice[m.id] ?? office.id, name: linkName[m.id] ?? m.fromName ?? '' }, 'lk' + m.id) }}>
                        <input value={linkName[m.id] ?? m.fromName ?? ''} onChange={(e) => setLinkName((p) => ({ ...p, [m.id]: e.target.value }))} placeholder="Their name" maxLength={80} aria-label="Sender name" />
                        <select value={linkOffice[m.id] ?? office.id} onChange={(e) => setLinkOffice((p) => ({ ...p, [m.id]: e.target.value }))} aria-label="Client">{offices.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
                        <button type="submit" className="of-btn primary" disabled={busy === 'lk' + m.id}>Save sender</button>
                        <button type="button" className="of-btn ghost" onClick={() => post({ action: 'dismiss', id: m.id }, 'dm' + m.id)}>Dismiss</button>
                      </form>
                    </>
                  )}
                </article>
              )
            })}
          </div>
        )}
        {elsewhere > 0 && <p className="of-msg-read">{elsewhere} more held in other offices.</p>}

        <form className="of-log" onSubmit={async (e) => { e.preventDefault(); if (await post({ action: 'log', from, body }, 'log')) setBody('') }}>
          <b>Log a message yourself</b>
          <input value={from} onChange={(e) => setFrom(e.target.value)} placeholder="From: phone number or email" maxLength={120} aria-label="Sender phone or email" />
          <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="Paste what the customer wrote" maxLength={4000} rows={2} aria-label="Message text" />
          <button type="submit" className="of-btn" disabled={busy === 'log' || from.trim().length < 5 || body.trim().length < 2}>{busy === 'log' ? 'Reading…' : 'Give to Ivy'}</button>
        </form>
      </section>

      <section className="card">
        <details className="of-settings">
          <summary>Front desk settings<span className="muted">{desk ? `${desk.contacts.length} contacts · ${desk.keys.filter((k) => !k.revokedAt).length} lines · auto-routing ${desk.autoRoute ? 'on' : 'off'}` : ''}</span></summary>

          <div className="of-set">
            <label className="of-toggle"><input type="checkbox" checked={desk?.autoRoute ?? true} disabled={!desk || busy === 'auto'} onChange={(e) => post({ action: 'auto', on: e.target.checked }, 'auto')} /><span>Ivy routes messages from known senders on her own</span></label>
            <p className="muted">Off: every message waits here for you. Either way, messages from unknown senders are always held, and the work that follows still stops for your approval when it is public or financial.</p>
          </div>

          <div className="of-set">
            <h3>Known senders for {office.name}</h3>
            {(desk?.contacts ?? []).filter((c) => c.officeId === office.id).length === 0 ? <p className="empty">None yet. Add the owner or manager who messages you.</p> : (
              <ul className="of-list">{desk!.contacts.filter((c) => c.officeId === office.id).map((c) => <li key={c.id}><span><b>{c.name}</b><small>{c.email ?? (c.phone ? `…${c.phone.slice(-4)} (phone)` : '')}</small></span><button type="button" className="chip" disabled={busy === 'uc' + c.id} onClick={() => post({ action: 'uncontact', id: c.id }, 'uc' + c.id)}>Remove</button></li>)}</ul>
            )}
            <form className="of-row3" onSubmit={async (e) => { e.preventDefault(); if (await post({ action: 'contact', officeId: office.id, name: cName, address: cAddr }, 'ct')) { setCName(''); setCAddr('') } }}>
              <input value={cName} onChange={(e) => setCName(e.target.value)} placeholder="Name" maxLength={80} aria-label="Contact name" />
              <input value={cAddr} onChange={(e) => setCAddr(e.target.value)} placeholder="Phone or email" maxLength={120} aria-label="Contact phone or email" />
              <button type="submit" className="of-btn" disabled={busy === 'ct' || !cName.trim() || cAddr.trim().length < 5}>Add</button>
            </form>
          </div>

          <div className="of-set">
            <h3>Lines (where messages arrive)</h3>
            <p className="muted">A line is a private web address. Point a text-message number’s “incoming message” webhook or an email forwarder at it and every message lands here. All lines feed one front desk; the sender decides the client.</p>
            {(desk?.keys ?? []).length > 0 && <ul className="of-list">{desk!.keys.map((k) => <li key={k.id} className={k.revokedAt ? 'off' : ''}><span><b>{k.label}</b><small>{k.revokedAt ? 'turned off' : k.lastUsedAt ? `last message ${when(k.lastUsedAt, now)}` : 'no message yet'}</small></span>{!k.revokedAt && <button type="button" className="chip" disabled={busy === 'uk' + k.id} onClick={() => post({ action: 'unkey', id: k.id }, 'uk' + k.id)}>Turn off</button>}</li>)}</ul>}
            {secret ? (
              <div className="of-secret" role="status">
                <b>Copy this address now. It is shown once.</b>
                <code>{url}</code>
                <div className="of-msg-actions"><button type="button" className="of-btn primary" onClick={async () => { try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1800) } catch { /* the address stays visible to copy by hand */ } }}>{copied ? 'Copied' : 'Copy address'}</button><button type="button" className="of-btn ghost" onClick={() => setSecret('')}>I saved it</button></div>
              </div>
            ) : (
              <form className="of-row3 two" onSubmit={async (e) => { e.preventDefault(); const r = await post({ action: 'key', label }, 'key'); if (r && typeof r.secret === 'string') { setSecret(r.secret); setLabel('') } }}>
                <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Name, e.g. Odyssey text line" maxLength={60} aria-label="Line name" />
                <button type="submit" className="of-btn" disabled={busy === 'key' || label.trim().length < 2}>Create line</button>
              </form>
            )}
          </div>
        </details>
      </section>
    </>
  )
}
