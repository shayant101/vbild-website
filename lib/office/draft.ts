/**
 * Optional: let a language model write the packet for a step instead of the playbook brief.
 * Only used when ANTHROPIC_API_KEY is set. The model gets no tools and no data access;
 * it writes text for a human to review. On any failure the caller falls back to the playbook.
 */
import { agentById, officeById } from './roster'
import { draftPrompt } from './playbooks'
import type { DraftJob } from './service'

export const draftingConfigured = () => Boolean(process.env.ANTHROPIC_API_KEY)

export async function writeDraft(job: DraftJob): Promise<string | null> {
  const key = process.env.ANTHROPIC_API_KEY
  const agent = agentById(job.agentId); const office = officeById(job.officeId)
  if (!key || !agent || !office) return null
  const base = (process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com').replace(/\/+$/, '')
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 45_000)
  try {
    const res = await fetch(`${base}/v1/messages`, {
      method: 'POST', signal: ctrl.signal,
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({
        model: process.env.OFFICE_MODEL || 'claude-sonnet-5-6', max_tokens: 900,
        system: `${agent.charter} You are ${agent.name}, ${agent.title}.`,
        messages: [{ role: 'user', content: draftPrompt(job.step, job.goal, office, job.inputs, job.feedback) }],
      }),
    })
    if (!res.ok) { console.warn('[office] draft failed', res.status); return null }
    const j = (await res.json()) as { content?: { type?: string; text?: string }[] }
    const text = (j.content ?? []).filter((c) => c.type === 'text' && typeof c.text === 'string').map((c) => c.text).join('\n')
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, 6000)
    return text.length >= 20 ? text : null
  } catch (e) { console.warn('[office] draft error', e instanceof Error ? e.name : 'unknown'); return null } finally { clearTimeout(timer) }
}
