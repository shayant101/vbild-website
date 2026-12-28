import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { ADMIN_COOKIE, verifySession } from '@/lib/auth'
import { OFFICES, officeById, staffOf } from '@/lib/office/roster'
import { teamDbConfigured } from '@/lib/team/db'
import { processMemoryStore } from '@/lib/office/store'
import { pgStore } from '@/lib/office/store-pg'
import { withOfficeDb } from '@/lib/office/db'
import { snapshot, type Snapshot } from '@/lib/office/service'
import { draftingConfigured } from '@/lib/office/draft'
import { loadSignals } from '@/lib/office/signals'
import OfficeClient from './OfficeClient'
import './office.css'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Agent office · Vbild Team', manifest: '/office.webmanifest', appleWebApp: { capable: true, title: 'Office', statusBarStyle: 'black-translucent' as const }, icons: { apple: '/office-apple-touch.png' } }
export const viewport = { themeColor: '#06060e', viewportFit: 'cover' as const }

export default async function OfficePage({ searchParams }: { searchParams: Promise<{ office?: string }> }) {
  // Owner only: other team members are sent back to the portal home.
  const who = await verifySession((await cookies()).get(ADMIN_COOKIE)?.value)
  if (who?.role !== 'admin') redirect('/admin')
  const { office: wanted } = await searchParams
  const office = officeById(wanted ?? '') ?? OFFICES[0]
  const mode = draftingConfigured() ? 'drafting' : 'rehearsal'
  const now = Date.now()
  let initial: Snapshot | null = null
  let loadError = ''
  try {
    initial = await withOfficeDb(() => snapshot(teamDbConfigured() ? pgStore() : processMemoryStore(), office.id, mode, now))
  } catch (e) {
    console.error('[office] page load failed', e instanceof Error ? e.message : e)
    loadError = 'The office database could not be reached. The floor is shown empty; nothing was lost.'
  }
  const signals = await loadSignals(office.id)
  return <OfficeClient key={office.id} offices={OFFICES} office={office} staff={staffOf(office.id)} initial={initial} signals={signals} loadError={loadError} />
}
