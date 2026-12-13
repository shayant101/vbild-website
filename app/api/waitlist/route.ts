import { NextRequest, NextResponse } from 'next/server'
import { db, newId, sha256, teamDbConfigured } from '@/lib/team/db'

export const dynamic = 'force-dynamic'
const clip = (v: unknown, n: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : null)

export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => ({}))
  const email = clip(b.email, 200)
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return NextResponse.json({ error: 'Please enter a valid email.' }, { status: 400 })
  if (!teamDbConfigured()) return NextResponse.json({ error: 'Sign-ups are paused for a moment. Please try again shortly.' }, { status: 503 })
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim()
  const ipHash = ip ? sha256(ip + (process.env.ADMIN_SESSION_SECRET ?? '')).slice(0, 24) : null
  try {
    const d = db()
    if (ipHash) {
      const recent = await d`select count(*)::int n from scan.atlas_waitlist where ip_hash = ${ipHash} and created_at > now() - interval '1 hour'`
      if (recent[0].n >= 10) return NextResponse.json({ error: 'Too many sign-ups from this connection. Try again later.' }, { status: 429 })
    }
    const plan = b.plan && typeof b.plan === 'object' ? JSON.stringify(b.plan).slice(0, 20000) : null
    const answers = b.plan?.answers ?? {}
    await d`insert into scan.atlas_waitlist (id, email, name, city, concept, opening, stage, plan, source, ip_hash)
      values (${newId('w')}, ${email.toLowerCase()}, ${clip(b.name, 120)}, ${clip(b.city, 120) ?? clip(answers.state, 10)}, ${clip(answers.concept, 40)}, ${clip(b.opening, 20) ?? clip(answers.timeline, 20)}, ${clip(answers.stage, 20)}, ${plan ? d.json(JSON.parse(plan)) : null}, ${clip(b.source, 40)}, ${ipHash})`
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('[waitlist]', e instanceof Error ? e.message : e)
    return NextResponse.json({ error: 'Could not save right now. Please try again.' }, { status: 500 })
  }
}
