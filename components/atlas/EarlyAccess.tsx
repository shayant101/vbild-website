'use client'

import { useState } from 'react'

export default function EarlyAccess({ source = 'home', plan, compact = false }: { source?: string; plan?: unknown; compact?: boolean }) {
  const [f, setF] = useState({ email: '', name: '', city: '', opening: '' })
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'err'>('idle')
  const [msg, setMsg] = useState('')
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setState('busy'); setMsg('')
    try {
      const r = await fetch('/api/waitlist', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...f, source, plan }) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error || 'Something went wrong')
      setState('done')
    } catch (x) { setState('err'); setMsg(x instanceof Error ? x.message : 'Something went wrong') }
  }
  if (state === 'done') return <div className="at-done"><b>You’re on the list.</b> We’ll reach out personally to walk through your opening plan.</div>
  return (
    <form className={`at-form${compact ? ' compact' : ''}`} onSubmit={submit}>
      <input type="email" required placeholder="Email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} aria-label="Email" />
      {!compact && <input placeholder="Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} aria-label="Name" />}
      {!compact && <input placeholder="City" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} aria-label="City" />}
      {!compact && (
        <select value={f.opening} onChange={(e) => setF({ ...f, opening: e.target.value })} aria-label="When are you opening?">
          <option value="">When are you opening?</option>
          <option value="lt3">Within 3 months</option>
          <option value="3to6">3–6 months</option>
          <option value="6to12">6–12 months</option>
          <option value="gt12">12+ months / exploring</option>
        </select>
      )}
      <button className="at-btn" disabled={state === 'busy'}>{state === 'busy' ? 'Sending…' : compact ? 'Save my plan' : 'Get early access'}</button>
      {state === 'err' && <p className="at-err">{msg}</p>}
    </form>
  )
}
