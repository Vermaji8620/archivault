import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

export function proxy(request: NextRequest) {
  if (request.cookies.get('av_session')?.value) return NextResponse.next()
  return NextResponse.redirect(new URL('/login', request.url))
}

export const config = {
  matcher: [
    '/overview/:path*',
    '/search/:path*',
    '/documents/:path*',
    '/sources/:path*',
    '/analytics/:path*',
    '/team/:path*',
    '/settings/:path*',
  ],
}
