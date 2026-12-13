'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Mark } from '@/components/Logo'

export function AtlasNav() {
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8)
    on(); window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
  const links = [
    { href: '/#how', label: 'How it works' },
    { href: '/#map', label: 'What we cover' },
    { href: '/#pos', label: 'Choosing a POS' },
    { href: '/#faq', label: 'FAQ' },
  ]
  return (
    <header className={`at-nav${scrolled ? ' scrolled' : ''}`}>
      <div className="at-wrap at-nav-in">
        <Link href="/" className="at-brand" aria-label="Vbild home"><Mark size={26} /><span>Vbild</span></Link>
        <div className={`at-links${open ? ' open' : ''}`} onClick={() => setOpen(false)}>
          {links.map((l) => <Link key={l.href} href={l.href}>{l.label}</Link>)}
          <Link href="/plan" className="at-btn at-btn-sm">Build my plan</Link>
        </div>
        <button className="at-burger" aria-label="Menu" onClick={() => setOpen((o) => !o)}>{open ? '✕' : '☰'}</button>
      </div>
    </header>
  )
}

export function AtlasFooter() {
  return (
    <footer className="at-footer">
      <div className="at-wrap at-footer-in">
        <div>
          <div className="at-brand"><Mark size={22} /><span>Vbild</span></div>
          <p>The guided way to open a restaurant — before day one and after.</p>
        </div>
        <div className="at-footer-links">
          <Link href="/plan">Build my plan</Link>
          <Link href="/#how">How it works</Link>
          <Link href="/#faq">FAQ</Link>
          <Link href="/#early">Get early access</Link>
        </div>
      </div>
      <div className="at-wrap at-fine">© {new Date().getFullYear()} Vbild, Inc. Vbild is not a law or accounting firm; plans are guidance, not legal or tax advice.</div>
    </footer>
  )
}
