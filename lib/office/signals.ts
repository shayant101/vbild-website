/**
 * Live inbox: real items from the rest of the portal, pinned to the agent who would handle them.
 * Read-only. Nothing here is invented; an office with no connected project simply has none.
 */
import { loadToday } from '@/lib/admin/today'
import { detailFor } from '@/lib/data/project-detail'
import { OFFICES, officeById } from './roster'

export type Signal = { id: string; agentId: string; tone: 'red' | 'amber' | 'blue' | 'green' | 'grey'; title: string; sub?: string; href: string; amount?: number }

export async function loadSignals(officeId: string): Promise<Signal[]> {
  const office = officeById(officeId)
  if (!office) return []
  try {
    const t = await loadToday()
    const out: Signal[] = []
    const clientProjects = new Set(OFFICES.filter((o) => o.id !== 'vbild-hq').flatMap((o) => o.projectIds))
    if (officeId === 'odyssey-vr') {
      t.actions.filter((a) => a.kind === 'payout' || a.kind === 'info').forEach((a, i) => out.push({ id: `pay${i}`, agentId: 'ody-payments', tone: a.tone, title: a.title, sub: a.sub, href: a.href, amount: a.amount }))
      const ops = detailFor('odyssey-vr').opsIds
      t.requests.filter((q) => ops.includes(q.projectId)).slice(0, 6).forEach((q) => out.push({ id: `req${q.id}`, agentId: 'ody-ops', tone: 'blue', title: `Owner request: ${q.summary ?? q.body.slice(0, 80)}`, sub: q.status.replace('_', ' '), href: '/admin/projects/odyssey-vr?tab=work' }))
      t.work.filter((w) => w.projectId === 'odyssey-vr').slice(0, 6).forEach((w) => out.push({ id: w.id, agentId: 'ody-web', tone: w.status === 'doing' ? 'green' : 'amber', title: w.title, sub: `${w.kind} · ${w.status === 'doing' ? 'in progress' : 'to do'}`, href: '/admin/projects/odyssey-vr?tab=work' }))
      const pulse = t.projects.find((p) => p.id === 'odyssey-vr')?.pulse
      if (pulse) out.push({ id: 'pulse', agentId: 'ody-analyst', tone: 'grey', title: pulse, sub: 'from the booking ledger', href: '/admin/projects/odyssey-vr' })
    } else if (officeId === 'vbild-hq') {
      t.leads.filter((l) => l.status === 'new').slice(0, 6).forEach((l) => out.push({ id: l.id, agentId: 'hq-growth', tone: 'blue', title: `New lead: ${l.name}${l.businessName ? ` (${l.businessName})` : ''}`, sub: new Date(l.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), href: '/admin/leads' }))
      t.work.filter((w) => !clientProjects.has(w.projectId)).slice(0, 6).forEach((w) => out.push({ id: w.id, agentId: 'hq-builder', tone: w.status === 'doing' ? 'green' : 'amber', title: w.title, sub: `${w.projectId} · ${w.kind}`, href: `/admin/projects/${w.projectId}?tab=work` }))
      t.actions.filter((a) => a.kind === 'setup').forEach((a, i) => out.push({ id: `setup${i}`, agentId: 'hq-builder', tone: 'grey', title: a.title, sub: a.sub, href: a.href }))
    } else {
      t.work.filter((w) => office.projectIds.includes(w.projectId)).slice(0, 6).forEach((w) => out.push({ id: w.id, agentId: `${officeId.split('-')[0]}-web`, tone: 'amber', title: w.title, sub: w.kind, href: `/admin/projects/${w.projectId}?tab=work` }))
    }
    return out
  } catch (e) { console.warn('[office] signals failed', e instanceof Error ? e.message : e); return [] }
}
