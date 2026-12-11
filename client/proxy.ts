import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

export async function proxy(request: NextRequest) {
  const hasSessionCookie = Boolean(request.cookies.get('av_session')?.value)
  if (request.nextUrl.pathname === '/login') {
    if (hasSessionCookie) {
      const apiBase = (process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:4000/api').replace(/\/+$/, '')
      try {
        const sessionResponse = await fetch(`${apiBase}/auth/me`, {
          headers: { cookie: request.headers.get('cookie') || '' },
          cache: 'no-store',
        })
        if (sessionResponse.ok) return NextResponse.redirect(new URL('/overview', request.url))
      } catch {
        // Keep the login page available if the session service cannot be reached.
      }
    }
    return NextResponse.next()
  }
  if (hasSessionCookie) return NextResponse.next()
  return NextResponse.redirect(new URL('/login', request.url))
}

export const config = {
  matcher: [
    '/login',
    '/overview/:path*',
    '/search/:path*',
    '/documents/:path*',
    '/sources/:path*',
    '/analytics/:path*',
    '/team/:path*',
    '/settings/:path*',
  ],
}
