'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import HeroCanvas from '@/components/HeroCanvas'
import Hero3DLoader from '@/components/Hero3DLoader'
import { CONCEPTS, STATES, type Concept } from '@/lib/atlas/plan'

const WORDS = ['taquería', 'café', 'food truck', 'ramen bar', 'bakery', 'burger joint', 'cocktail bar', 'restaurant']

export default function AtlasHero() {
  const router = useRouter()
  const [wordIndex, setWordIndex] = useState(0)
  const [shown, setShown] = useState(WORDS[0])
  const [deleting, setDeleting] = useState(false)
  const t = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [concept, setConcept] = useState<Concept>('counter')
  const [state, setState] = useState('CA')

  useEffect(() => {
    const target = WORDS[wordIndex]
    if (!deleting && shown.length < target.length) t.current = setTimeout(() => setShown(target.slice(0, shown.length + 1)), 85)
    else if (!deleting && shown.length === target.length) t.current = setTimeout(() => setDeleting(true), 2000)
    else if (deleting && shown.length > 0) t.current = setTimeout(() => setShown(shown.slice(0, -1)), 45)
    else if (deleting) { setDeleting(false); setWordIndex((i) => (i + 1) % WORDS.length) }
    return () => { if (t.current) clearTimeout(t.current) }
  }, [shown, deleting, wordIndex])

  return (
    <section id="hero" className="hero-v3">
      <div className="hero-glow-1" />
      <div className="hero-glow-2" />
      <HeroCanvas />
      <div className="hero-3d-wrap" aria-hidden><Hero3DLoader /></div>

      <div className="hero-content">
        <div className="hero-badge"><span className="pulse-dot" />Stripe Atlas for restaurants</div>
        <h1 className="hero-headline hero-headline-v3">
          Open your <span className="az-type"><span className="type-target">{shown}</span><span className="type-cursor" /></span><br />
          right <span className="grad-text">the first time.</span>
        </h1>
        <p className="hero-sub">Everything between “I’m opening a restaurant” and day one — entity and taxes, permits, menu costing and the right POS — sequenced into one plan built for your concept and your state.</p>
        <div className="hero-scan">
          <form className="sb sb-hero" onSubmit={(e) => { e.preventDefault(); router.push(`/plan?concept=${concept}&state=${state}`) }}>
            <div className="sb-row az-start">
              <select value={concept} onChange={(e) => setConcept(e.target.value as Concept)} aria-label="What are you opening?">
                {CONCEPTS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
              <select value={state} onChange={(e) => setState(e.target.value)} aria-label="State" className="az-state">
                {STATES.map((s) => <option key={s}>{s}</option>)}
              </select>
              <button type="submit">Build my opening plan</button>
            </div>
            <div className="sb-hint">Free · about 2 minutes · no sign-up. We don’t sell a POS or take referral fees.</div>
          </form>
        </div>
        <p className="hero-under">For first-time and independent owners · cafés, counters, full service, bars, food trucks and delivery kitchens · all 50 states.</p>
      </div>
    </section>
  )
}
