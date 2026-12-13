'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import Logo from '@/components/Logo'
import ThemeToggle from '@/components/ThemeToggle'

const LINKS = [
  { label: 'Live plan', href: '/#demo' },
  { label: 'The map', href: '/#map' },
  { label: 'POS', href: '/#pos' },
  { label: 'After day one', href: '/#after' },
  { label: 'FAQ', href: '/#faq' },
]

/** Same glass nav as the original site, pointed at the restaurant-launch product. */
export function AtlasNav() {
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 20)
    on(); window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
  return (
    <>
      <nav className={scrolled ? 'scrolled' : ''}>
        <Logo size={30} />
        <ul className="nav-links">{LINKS.map((l) => <li key={l.href}><Link href={l.href}>{l.label}</Link></li>)}</ul>
        <div className="nav-right">
          <ThemeToggle />
          <Link href="/plan" className="nav-cta">Build my plan</Link>
        </div>
        <button className="hamburger" aria-label="Toggle menu" onClick={() => setOpen((o) => !o)}><span /><span /><span /></button>
      </nav>
      <div className={`mobile-menu${open ? ' open' : ''}`}>
        {LINKS.map((l) => <Link key={l.href} href={l.href} onClick={() => setOpen(false)}>{l.label}</Link>)}
        <Link href="/plan" onClick={() => setOpen(false)}>Build my plan →</Link>
      </div>
    </>
  )
}

export function AtlasFooter() {
  return (
    <footer>
      <Logo size={24} />
      <p>© {new Date().getFullYear()} Vbild Inc. · Open your restaurant right the first time. Guidance, not legal or tax advice.</p>
      <ul className="footer-links">
        <li><Link href="/plan">Build my plan</Link></li>
        <li><Link href="/#map">The map</Link></li>
        <li><Link href="/#pos">POS</Link></li>
        <li><Link href="/#faq">FAQ</Link></li>
        <li><Link href="/#cta">Early access</Link></li>
        <li><Link href="/admin">Team</Link></li>
      </ul>
    </footer>
  )
}
