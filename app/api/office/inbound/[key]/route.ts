import { NextRequest, NextResponse } from 'next/server'
import { randomBytes } from 'crypto'
import { teamDbConfigured } from '@/lib/team/db'
import { processMemoryStore } from '@/lib/office/store'
import { pgStore } from '@/lib/office/store-pg'
import { deskStore } from '@/lib/office/desk-store'
import { withOfficeDb } from '@/lib/office/db'
import { hashKey, parseInbound, receive } from '@/lib/office/frontdesk'
import { draftingConfigured } from '@/lib/office/draft'

/**
 * Where a text-message provider or an email forwarder delivers a customer's message.
 * The secret in the URL is the only credential; it is created (and can be turned off)
 * in the office. Nothing is ever sent back to the customer from here.
 */
export const dynamic = 'force-dynamic'
const newId = (p: string) => `${p}_${randomBytes(9).toString('base64url')}`
const XML = '<?xml version="1.0" encoding="UTF-8"?><Response></Response>'

export async function POST(req: NextRequest, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(key)) return NextResponse.json({ error: 'not found' }, { status: 404 })
  try {
    const raw0 = await req.text()
    return await withOfficeDb(async () => {
    const desk = deskStore(); const now = Date.now()
    const line = await desk.keyByHash(hashKey(key), now)
    if (!line) return NextResponse.json({ error: 'not found' }, { status: 404 })
    const raw = raw0
    if (raw.length > 16_000) return NextResponse.json({ error: 'too large' }, { status: 413 })
    const parsed = parseInbound(req.headers.get('content-type') ?? '', raw)
    if (!parsed) return NextResponse.json({ error: 'Send form fields (From, Body) or JSON ({"from","body"}).' }, { status: 400 })
    const r = await receive(desk, teamDbConfigured() ? pgStore() : processMemoryStore(), { ...parsed.incoming, keyId: line.id }, { now, newId, mode: draftingConfigured() ? 'drafting' : 'rehearsal' })
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status })
    if (parsed.reply === 'xml') return new NextResponse(XML, { headers: { 'content-type': 'text/xml' } })
    return NextResponse.json({ ok: true, id: r.item.id, status: r.item.status, duplicate: r.duplicate ?? false })
    })
  } catch (e) { console.error('[office] inbound failed', e instanceof Error ? e.message : e); return NextResponse.json({ error: 'try again' }, { status: 500 }) }
}
