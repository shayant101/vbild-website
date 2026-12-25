import { OFFICES, officeById, staffOf } from '@/lib/office/roster'
import { teamDbConfigured } from '@/lib/team/db'
import { processMemoryStore } from '@/lib/office/store'
import { pgStore } from '@/lib/office/store-pg'
import { snapshot, type Snapshot } from '@/lib/office/service'
import { draftingConfigured } from '@/lib/office/draft'
import { loadSignals } from '@/lib/office/signals'
import OfficeClient from './OfficeClient'
import './office.css'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Agent office · Vbild Team' }

export default async function OfficePage({ searchParams }: { searchParams: Promise<{ office?: string }> }) {
  const { office: wanted } = await searchParams
  const office = officeById(wanted ?? '') ?? OFFICES[0]
  const store = teamDbConfigured() ? pgStore() : processMemoryStore()
  const mode = draftingConfigured() ? 'drafting' : 'rehearsal'
  const now = Date.now()
  let initial: Snapshot | null = null
  let loadError = ''
  try {
    initial = await snapshot(store, office.id, mode, now)
  } catch (e) {
    console.error('[office] page load failed', e instanceof Error ? e.message : e)
    loadError = 'The office database could not be reached. The floor is shown empty; nothing was lost.'
  }
  const signals = await loadSignals(office.id)
  return <OfficeClient key={office.id} offices={OFFICES} office={office} staff={staffOf(office.id)} initial={initial} signals={signals} loadError={loadError} />
}
