import Link from 'next/link'
import { AtlasFooter, AtlasNav } from '@/components/atlas/AtlasChrome'
import AtlasHero from '@/components/atlas/AtlasHero'
import PlanTheater from '@/components/atlas/PlanTheater'
import PosExplorer from '@/components/atlas/PosExplorer'
import AfterBrief from '@/components/atlas/AfterBrief'
import EarlyAccess from '@/components/atlas/EarlyAccess'
import MarqueeBar from '@/components/MarqueeBar'
import FadeIn from '@/components/FadeIn'
import TiltCard from '@/components/TiltCard'

const MARQUEE = [
  { icon: '🧮', label: 'Break-even model' }, { icon: '🏛️', label: 'LLC & EIN' }, { icon: '🧾', label: 'Sales tax permit' },
  { icon: '📍', label: 'Zoning check' }, { icon: '✍️', label: 'Lease terms' }, { icon: '🩺', label: 'Health plan review' },
  { icon: '🔥', label: 'Fire inspection' }, { icon: '🍷', label: 'Alcohol license' }, { icon: '📋', label: 'Menu costing' },
  { icon: '💳', label: 'POS & payments' }, { icon: '🧑‍🍳', label: 'Hiring & training' }, { icon: '🚪', label: 'Day one' },
]

const ACTS = [
  { img: '/categories/pros.jpg', alt: 'Contractor checking a phone outside a build site at dawn', acc: '#f59e0b', name: 'Before you sign', line: 'Protect the money', who: 'The lease and the build-out are where first-time owners lose the most. We check the space and the numbers before you commit.', tags: ['Break-even', 'Zoning', 'Hood & grease trap', 'Lease terms', 'Budget + contingency'] },
  { img: '/categories/places.jpg', alt: 'Bartender beside a point-of-sale tablet in a dim restaurant', acc: '#818cf8', name: 'Before you open', line: 'Set it up once, correctly', who: 'Entity, taxes, permits, menu and systems, in the order that respects every lead time — with only the software your concept needs.', tags: ['LLC & EIN', 'Sales tax', 'Health & fire', 'Menu costing', 'POS profile'] },
  { img: '/categories/venues.jpg', alt: 'Guests lining up at a host stand on opening night', acc: '#22d3ee', name: 'After day one', line: 'Keep it healthy', who: 'Your pre-opening plan becomes the baseline. We watch prime cost, reviews and sales against it and tell you what needs attention.', tags: ['Prime cost', 'Reviews', 'Item sales', 'Weekly brief', 'AI team (later)'] },
]

const STATS = [
  { num: '$63,598', head: 'Average over budget', body: 'What owners overspent to open, in a 2025 survey of 246 US restaurateurs. Most of it is decided before the first guest.', src: 'Lightspeed, 2025 ↗', url: 'https://www.lightspeedhq.com/blog/navigating-restaurant-cost-control/' },
  { num: '$375,500', head: 'Median cost to open', body: 'From a survey of 350+ independent owners — and build-out costs have risen since. There is very little room for a wrong call.', src: 'RestaurantOwner.com via Toast ↗', url: 'https://pos.toasttab.com/blog/on-the-line/how-much-does-it-cost-to-open-a-restaurant' },
  { num: '~17%', head: 'Close in year one', body: 'Share of new single-location restaurants that close in their first year, from BLS establishment data for the western US.', src: 'Luo & Stark, BLS data ↗', url: 'https://arxiv.org/pdf/1410.8603' },
]

const MAP = [
  { n: '01', t: 'Numbers & concept', d: 'A break-even model and a budget with real contingency, before anyone asks you to sign.' },
  { n: '02', t: 'Entity, banking & tax', d: 'LLC, EIN, bank account, sales-tax permit, payroll registration and insurance, in order.' },
  { n: '03', t: 'Location & lease', d: 'Zoning, hood, grease trap and power checks, and the lease terms that protect you.' },
  { n: '04', t: 'Permits & licenses', d: 'Health plan review, building, fire, signage and alcohol, sequenced by lead time.' },
  { n: '05', t: 'Menu & costing', d: 'Recipe costing, a short opening menu and supplier quotes so prices work on day one.' },
  { n: '06', t: 'POS, payments & software', d: 'A needs-based profile so you buy what your concept uses and skip what it doesn’t.' },
  { n: '07', t: 'Equipment & vendors', d: 'An equipment list driven by the menu, with lease-or-buy math and delivery timing.' },
  { n: '08', t: 'Hiring & training', d: 'Key hires, new-hire paperwork and practice services on your real system.' },
  { n: '09', t: 'Day one — and after', d: 'Soft open, Google profile, reviews and a weekly prime-cost check once you’re open.' },
]

const FAQ = [
  { q: 'Who is Vbild for?', a: 'Independent owners opening their first or second restaurant, café, bar, food truck or delivery kitchen in the US — especially anyone without a consultant or a restaurant group behind them.' },
  { q: 'Do you sell a POS or take referral fees?', a: 'No. We write down what your concept needs first, then compare vendors against it. If that ever changes, it will be disclosed on the plan itself.' },
  { q: 'Is this legal or tax advice?', a: 'No. We organize what needs to happen and when, and point you to the official agency for each step. For entity structure and taxes, use an accountant — we’ll tell you which questions to ask.' },
  { q: 'What happens after I open?', a: 'Everything you set up before day one becomes the baseline. After opening we track prime cost, reviews and sales against it, and help you act on what changes.' },
  { q: 'What does it cost?', a: 'The opening plan is free. We’re onboarding a small group of owners by hand right now — join early access and we’ll walk through your plan with you.' },
]

export default function Home() {
  return (
    <>
      <AtlasNav />
      <main>
        <AtlasHero />
        <MarqueeBar items={MARQUEE} />

        {/* Live plan */}
        <section id="demo" className="demo-section">
          <div className="container">
            <FadeIn>
              <div className="text-center">
                <span className="section-label">Live plan</span>
                <h2 className="section-title">Don&apos;t read about it.<br /><span className="grad-text">Watch it plan an opening.</span></h2>
                <p className="section-sub">Four real scenarios, on a loop: a fast-casual counter in California, a food truck in Texas, a full-service room in New York, a café in Florida. Every line on screen comes from the plan engine.</p>
              </div>
            </FadeIn>
            <FadeIn delay={120}>
              <PlanTheater inline loop />
              <div className="demo-section-foot">
                <Link href="/plan">Build the plan for your restaurant →</Link>
                <span>Six questions. No sign-up. Lead times are typical ranges and vary by city.</span>
              </div>
            </FadeIn>
          </div>
        </section>

        {/* Three acts */}
        <section id="acts" className="cats">
          <div className="container">
            <FadeIn>
              <div className="text-center">
                <span className="section-label">One plan, three moments</span>
                <h2 className="section-title">Opening a restaurant is three decisions.<br /><span className="grad-text">We stand next to you at each.</span></h2>
                <p className="section-sub">Sign the right lease. Set it up correctly. Keep it healthy once the doors open.</p>
              </div>
            </FadeIn>
            <div className="cats-grid">
              {ACTS.map((c, i) => (
                <FadeIn key={c.name} delay={i * 90}>
                  <Link href="/plan" className="cat-card" style={{ ['--acc' as string]: c.acc }}>
                    <div className="cat-img" style={{ backgroundImage: `url(${c.img})` }} role="img" aria-label={c.alt} />
                    <div className="cat-body">
                      <div className="cat-head"><h3>{c.name}</h3><span>{c.line}</span></div>
                      <p>{c.who}</p>
                      <ul>{c.tags.map((s) => <li key={s}>{s}</li>)}</ul>
                      <span className="cat-link">See it in your plan →</span>
                    </div>
                  </Link>
                </FadeIn>
              ))}
            </div>
          </div>
        </section>

        {/* Why */}
        <section id="why-now" className="whynow">
          <div className="container">
            <FadeIn>
              <div className="text-center">
                <span className="section-label">Why it matters</span>
                <h2 className="section-title">The expensive part of opening<br /><span className="grad-text">happens before you open.</span></h2>
              </div>
            </FadeIn>
            <div className="whynow-grid">
              {STATS.map((s, i) => (
                <FadeIn key={s.head} delay={i * 90}>
                  <div className="whynow-card">
                    <div className="whynow-num">{s.num}</div>
                    <h3>{s.head}</h3>
                    <p>{s.body}</p>
                    <a className="whynow-src" href={s.url} target="_blank" rel="noreferrer">{s.src}</a>
                  </div>
                </FadeIn>
              ))}
            </div>
            <FadeIn delay={200}>
              <blockquote className="whynow-quote">
                <p>&ldquo;I&apos;ve watched owners sign up for the wrong POS, the wrong processor and the wrong lease before they ever served a customer — because nobody unbiased was in the room.&rdquo;</p>
                <div className="whynow-quote-by">— Shayan Toor, founder</div>
              </blockquote>
            </FadeIn>
          </div>
        </section>

        {/* Map */}
        <section id="map">
          <div className="container">
            <FadeIn>
              <div className="text-center">
                <span className="section-label">The map</span>
                <h2 className="section-title">Every step after you decide to open.<br /><span className="grad-text">In the right order.</span></h2>
                <p className="section-sub">Mapped once for your concept and your state, with the critical path flagged.</p>
              </div>
            </FadeIn>
            <div className="az-map">
              {MAP.map((m, i) => (
                <FadeIn key={m.n} delay={(i % 3) * 90}>
                  <TiltCard className="step-card az-map-card"><span className="step-num">{m.n}</span><h3>{m.t}</h3><p>{m.d}</p></TiltCard>
                </FadeIn>
              ))}
            </div>
          </div>
        </section>

        {/* POS */}
        <section id="pos" className="az-alt">
          <div className="container">
            <FadeIn>
              <div className="text-center">
                <span className="section-label">Choosing a POS</span>
                <h2 className="section-title">The system you need,<br /><span className="grad-text">not the one with the best sales rep.</span></h2>
                <p className="section-sub">Pick a concept and watch the profile change. We start from how you&apos;ll operate, then compare vendors against it on total monthly cost.</p>
              </div>
            </FadeIn>
            <FadeIn delay={120}><PosExplorer /></FadeIn>
          </div>
        </section>

        {/* After */}
        <section id="after">
          <div className="container az-after">
            <FadeIn direction="right">
              <span className="section-label">After day one</span>
              <h2 className="section-title">The plan doesn&apos;t stop<br /><span className="grad-text">when the doors open.</span></h2>
              <p className="section-sub">The decisions you made before opening — menu costs, labor plan, systems — become the baseline. Once you&apos;re open, Vbild watches the numbers against it and tells you what needs attention this week.</p>
              <ul className="az-checks">
                <li><b>Weekly prime cost</b> — food plus labor against your plan</li>
                <li><b>Reviews and reputation</b> — what guests say, and what to fix</li>
                <li><b>Sales by item and daypart</b> — keep, cut or reprice</li>
                <li><b>Later: an AI team</b> — marketing, books and guest messages handled</li>
              </ul>
            </FadeIn>
            <FadeIn direction="left" delay={120}><AfterBrief /></FadeIn>
          </div>
        </section>

        {/* Founder */}
        <section id="founder" className="founder">
          <div className="container">
            <div className="founder-inner">
              <FadeIn>
                <div className="founder-card">
                  <div className="founder-avatar">ST</div>
                  <div><h3>Shayan Toor</h3><p className="founder-role">Founder &amp; CEO, Vbild</p></div>
                </div>
              </FadeIn>
              <FadeIn delay={100}>
                <div className="founder-text">
                  <span className="section-label">Built by an operator</span>
                  <h2 className="section-title">Vbild comes from inside restaurant tech.</h2>
                  <p>Shayan has spent years building and shipping restaurant technology and payments products, and running software for local businesses in production. The pattern is always the same: the most expensive mistakes happen before opening, when owners buy from whoever calls first. Vbild is the unbiased guide he wishes every new owner had.</p>
                  <ul className="founder-facts">
                    <li>Delaware C-corp, incorporated Sept 2025</li>
                    <li>Member of Anthropic&apos;s Claude for Startups</li>
                    <li>Production software live at restaurants and venues</li>
                    <li>Las Vegas · Southern California</li>
                  </ul>
                  <div className="founder-links">
                    <a href="https://www.linkedin.com/in/ssttoor" target="_blank" rel="noreferrer">LinkedIn ↗</a>
                    <Link href="/plan">Build a plan →</Link>
                  </div>
                </div>
              </FadeIn>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq">
          <div className="container az-faq">
            <FadeIn><div className="text-center"><span className="section-label">FAQ</span><h2 className="section-title">Straight answers.</h2></div></FadeIn>
            {FAQ.map((f, i) => <FadeIn key={f.q} delay={i * 50}><details><summary>{f.q}</summary><p>{f.a}</p></details></FadeIn>)}
          </div>
        </section>

        {/* CTA */}
        <section id="cta">
          <div className="cta-glow" />
          <div className="container" style={{ position: 'relative', zIndex: 1 }}>
            <FadeIn>
              <span className="section-label">Early access</span>
              <h2 className="section-title">Opening in the next year?<br /><span className="grad-text">Let&apos;s get it right the first time.</span></h2>
              <p className="section-sub" style={{ margin: '0 auto' }}>We&apos;re working with a small group of owners by hand. Join and we&apos;ll walk through your opening plan with you.</p>
              <EarlyAccess source="home" />
              <p className="cta-note">Or start now: <Link href="/plan" style={{ color: '#a5b4fc' }}>build your free opening plan →</Link></p>
            </FadeIn>
          </div>
        </section>
      </main>
      <AtlasFooter />
    </>
  )
}
