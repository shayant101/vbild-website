import Link from 'next/link'
import { AtlasFooter, AtlasNav } from '@/components/atlas/AtlasChrome'
import EarlyAccess from '@/components/atlas/EarlyAccess'

const MAP = [
  { n: '01', t: 'Numbers & concept', d: 'A break-even model and a budget with a real contingency — before anyone asks you to sign.' },
  { n: '02', t: 'Entity, banking & tax', d: 'LLC, EIN, bank account, sales-tax permit, payroll registration and insurance, in the right order.' },
  { n: '03', t: 'Location & lease', d: 'Zoning, hood, grease trap and power checks, plus the lease terms that protect you during build-out.' },
  { n: '04', t: 'Permits & licenses', d: 'Health plan review, building, fire, signage and alcohol — sequenced around the longest lead times.' },
  { n: '05', t: 'Menu & costing', d: 'Recipe costing, a short opening menu and supplier quotes, so prices work on day one.' },
  { n: '06', t: 'POS, payments & software', d: 'A needs-based system profile so you buy what your concept uses — and skip what it doesn’t.' },
  { n: '07', t: 'Equipment & vendors', d: 'An equipment list driven by your menu, with lease-or-buy math and delivery timing.' },
  { n: '08', t: 'Hiring & training', d: 'Key hires, new-hire paperwork and practice services on your real system.' },
  { n: '09', t: 'Day one — and after', d: 'Soft open, Google profile, reviews, and a weekly prime-cost check once you’re open.' },
]

const FAQ = [
  { q: 'Who is Vbild for?', a: 'Independent owners opening their first or second restaurant, café, bar, food truck or delivery kitchen in the US — especially anyone without a consultant or a group behind them.' },
  { q: 'Do you sell a POS or take referral fees?', a: 'No. The whole point is an honest recommendation: we write down what your concept needs, then compare vendors against it. If that ever changes, we’ll say so on the plan.' },
  { q: 'Is this legal or tax advice?', a: 'No. We organize what needs to happen and when, and point you to the official agency for each step. For entity structure and taxes, use an accountant — we’ll tell you which questions to ask.' },
  { q: 'What happens after I open?', a: 'Everything you set up before day one becomes the baseline. After opening we track prime cost, reviews and sales against it, and help you act on what changes.' },
  { q: 'What does it cost?', a: 'The opening plan is free. We’re onboarding a small group of owners by hand right now — join early access and we’ll walk through your plan with you.' },
]

export default function Home() {
  return (
    <div className="atlas">
      <AtlasNav />
      <main>
        {/* Hero */}
        <div className="at-hero">
          <div className="at-wrap at-hero-in">
            <span className="at-eyebrow">Stripe Atlas for restaurants</span>
            <h1>Open your restaurant right <em>the first time.</em></h1>
            <p className="at-lede">Everything between “I’m opening a restaurant” and day one — entity and tax setup, permits, menu costing and the right POS — in one guided plan. So your money goes into the restaurant, not into wrong decisions.</p>
            <div className="at-cta-row">
              <Link href="/plan" className="at-btn at-btn-lg">Build my opening plan →</Link>
              <a href="#how" className="at-link">How it works</a>
            </div>
            <p className="at-micro">Free · about 2 minutes · no account needed</p>
          </div>
          <div className="at-wrap">
            <div className="at-preview" aria-hidden>
              <div className="at-preview-head"><span>Your opening plan · fast casual in CA</span><span className="at-pill">39 steps · 6 on the critical path</span></div>
              <div className="at-preview-grid">
                {[
                  ['Now', 'Break-even model', 'critical'],
                  ['Now', 'EIN from the IRS — same day', ''],
                  ['Now', 'CDTFA seller’s permit', ''],
                  ['Month 1', 'Zoning + hood + grease trap check', 'critical'],
                  ['Month 2', 'Health department plan review', 'critical'],
                  ['Week −8', 'POS: counter + KDS + online ordering', ''],
                ].map(([w, t, c]) => (
                  <div key={t} className={`at-preview-row ${c}`}><span>{w}</span><b>{t}</b>{c && <i>critical</i>}</div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Problem */}
        <div className="at-band">
          <div className="at-wrap">
            <h2 className="at-h2">The expensive part of opening happens before you open.</h2>
            <p className="at-sub">Most first-time owners figure out permits, taxes and software one sales call at a time. The mistakes are made early and paid for all year.</p>
            <div className="at-stats">
              <div className="at-stat"><b>$63,598</b><span>average amount owners went over budget to open, in a 2025 survey of 246 US restaurateurs</span><a href="https://www.lightspeedhq.com/blog/navigating-restaurant-cost-control/" target="_blank" rel="noreferrer">Lightspeed, 2025</a></div>
              <div className="at-stat"><b>$375,500</b><span>median cost to open, from a survey of 350+ independent owners — and build-out costs have risen since</span><a href="https://pos.toasttab.com/blog/on-the-line/how-much-does-it-cost-to-open-a-restaurant" target="_blank" rel="noreferrer">RestaurantOwner.com via Toast</a></div>
              <div className="at-stat"><b>~17%</b><span>of new single-location restaurants close in their first year, per BLS establishment data for the western US</span><a href="https://arxiv.org/pdf/1410.8603" target="_blank" rel="noreferrer">Luo & Stark</a></div>
            </div>
            <blockquote className="at-quote">“I’ve watched owners sign up for the wrong POS, the wrong processor and the wrong lease before they ever served a customer — because nobody unbiased was in the room.”<cite>Shayan Toor, founder</cite></blockquote>
          </div>
        </div>

        {/* How */}
        <div className="at-section" id="how">
          <div className="at-wrap">
            <span className="at-eyebrow">How it works</span>
            <h2 className="at-h2">One plan, built around your restaurant.</h2>
            <div className="at-how">
              <div className="at-how-card"><span>1</span><h3>Tell us what you’re opening</h3><p>Concept, state, timeline, alcohol, how you’ll sell. Two minutes.</p></div>
              <div className="at-how-card"><span>2</span><h3>Get your sequenced plan</h3><p>Every step from today to day one, ordered by lead time, with the critical path flagged and the right agency for each filing.</p></div>
              <div className="at-how-card"><span>3</span><h3>Buy only what you need</h3><p>A needs-based profile for your POS and software, and the contract traps to avoid, before any vendor pitches you.</p></div>
              <div className="at-how-card"><span>4</span><h3>Keep going after day one</h3><p>Your setup becomes the baseline we track prime cost, reviews and sales against once you’re open.</p></div>
            </div>
          </div>
        </div>

        {/* Map */}
        <div className="at-section alt" id="map">
          <div className="at-wrap">
            <span className="at-eyebrow">What we cover</span>
            <h2 className="at-h2">Every step after you decide to open.</h2>
            <p className="at-sub">Mapped once, in the right order, for your concept and your state.</p>
            <div className="at-map">
              {MAP.map((m) => <div key={m.n} className="at-map-item"><span>{m.n}</span><h3>{m.t}</h3><p>{m.d}</p></div>)}
            </div>
          </div>
        </div>

        {/* POS */}
        <div className="at-section" id="pos">
          <div className="at-wrap at-split">
            <div>
              <span className="at-eyebrow">Choosing a POS</span>
              <h2 className="at-h2">The system you need, not the one with the best sales rep.</h2>
              <p className="at-sub">A food truck, a full-service dining room and a delivery-only kitchen need very different systems. We start from how you’ll actually operate, then compare vendors against that — with the total monthly cost, not the teaser rate.</p>
              <Link href="/plan" className="at-btn">See my POS profile →</Link>
            </div>
            <div className="at-pos-card">
              <div className="at-pos-head">POS profile · food truck</div>
              <div className="at-pos-col"><h4>Must have</h4><ul><li>Works offline and syncs later</li><li>Compact hardware with LTE</li><li>Low fixed monthly cost</li></ul></div>
              <div className="at-pos-col skip"><h4>Don’t pay for</h4><ul><li>Table management</li><li>Multi-terminal setups</li></ul></div>
              <div className="at-pos-col warn"><h4>Watch out for</h4><ul><li>Multi-year contracts and termination fees</li><li>Hardware you can’t take with you</li></ul></div>
            </div>
          </div>
        </div>

        {/* After day one */}
        <div className="at-section alt">
          <div className="at-wrap at-after">
            <div>
              <span className="at-eyebrow">After day one</span>
              <h2 className="at-h2">The plan doesn’t stop when the doors open.</h2>
              <p className="at-sub">The decisions you made before opening — menu costs, labor plan, systems — become the baseline. Once you’re open, Vbild watches the numbers against it and tells you what needs attention this week.</p>
            </div>
            <ul className="at-checks">
              <li><b>Weekly prime cost</b> — food plus labor against your plan</li>
              <li><b>Reviews and reputation</b> — what guests are saying, and what to fix</li>
              <li><b>Sales by item and daypart</b> — what to keep, cut or reprice</li>
              <li><b>Later: an AI team</b> — marketing, bookkeeping and guest messages handled for you</li>
            </ul>
          </div>
        </div>

        {/* Founder */}
        <div className="at-section">
          <div className="at-wrap at-founder">
            <div className="at-avatar" aria-hidden>ST</div>
            <div>
              <span className="at-eyebrow">Why we’re building this</span>
              <p className="at-founder-text">I’ve spent years building and shipping restaurant technology and payments products, and running software for local businesses in production. The pattern is always the same: the most expensive mistakes happen before opening, when owners are buying from whoever calls first. Vbild is the unbiased guide I wish every new owner had.</p>
              <p className="at-founder-name">Shayan Toor · Founder, Vbild</p>
            </div>
          </div>
        </div>

        {/* FAQ */}
        <div className="at-section alt" id="faq">
          <div className="at-wrap at-faq">
            <h2 className="at-h2">Questions</h2>
            {FAQ.map((f) => <details key={f.q}><summary>{f.q}</summary><p>{f.a}</p></details>)}
          </div>
        </div>

        {/* Early access */}
        <div className="at-section at-early" id="early">
          <div className="at-wrap at-early-in">
            <h2 className="at-h2">Opening in the next year?</h2>
            <p className="at-sub">We’re working with a small group of owners by hand. Get early access and we’ll walk through your plan with you.</p>
            <EarlyAccess source="home" />
            <p className="at-micro">Or start now: <Link href="/plan">build your free opening plan →</Link></p>
          </div>
        </div>
      </main>
      <AtlasFooter />
    </div>
  )
}
