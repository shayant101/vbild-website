import { Suspense } from 'react'
import type { Metadata } from 'next'
import { AtlasFooter, AtlasNav } from '@/components/atlas/AtlasChrome'
import Planner from '@/components/atlas/Planner'

export const metadata: Metadata = {
  title: 'Build your restaurant opening plan — Vbild',
  description: 'Answer six questions and get a sequenced plan from today to day one: entity and tax setup, permits, menu costing and a needs-based POS profile.',
}

export default function PlanPage() {
  return (
    <>
      <AtlasNav />
      <main className="az-plan"><div className="az-plan-glow" /><div className="container"><Suspense fallback={null}><Planner /></Suspense></div></main>
      <AtlasFooter />
    </>
  )
}
