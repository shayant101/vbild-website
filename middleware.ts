import { NextRequest, NextResponse } from 'next/server'
import { ADMIN_COOKIE, verifySession } from '@/lib/auth'

/**
 * Protected areas:
 *  - /admin/*                      team portal (passkey session)
 *  - the previous agency site      kept private for the team: /legacy (old homepage),
 *    /for/*, /demo, /investors, /scan/*, /start, /new-world and their APIs.
 * Public: / (restaurant-launch site), /plan, /api/waitlist.
 */
const LEGACY = ['/legacy', '/for', '/demo', '/investors', '/scan', '/start', '/new-world', '/api/scan', '/api/contact']
const isLegacy = (p: string) => LEGACY.some((x) => p === x || p.startsWith(x + '/'))

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl
  if (pathname.startsWith('/admin/login') || pathname.startsWith('/admin/invite/')) return NextResponse.next()

  const session = await verifySession(req.cookies.get(ADMIN_COOKIE)?.value)
  if (session) {
    const res = NextResponse.next()
    if (isLegacy(pathname)) res.headers.set('X-Robots-Tag', 'noindex, nofollow')
    return res
  }

  if (pathname.startsWith('/api/')) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  const url = req.nextUrl.clone()
  url.pathname = '/admin/login'
  url.search = ''
  url.searchParams.set('next', pathname)
  return NextResponse.redirect(url)
}

export const config = {
  matcher: ['/admin/:path*', '/legacy/:path*', '/legacy', '/for/:path*', '/demo/:path*', '/demo', '/investors/:path*', '/investors', '/scan/:path*', '/scan', '/start/:path*', '/start', '/new-world/:path*', '/new-world', '/api/scan/:path*', '/api/scan', '/api/contact'],
}
