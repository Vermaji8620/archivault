'use client'

import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { ApiError, apiRequest } from '@/lib/api'
import { Logo, Skeleton } from '@/components/ui'

type AuthState = 'checking' | 'authenticated' | 'unavailable'

export function AuthGate({ children }: { children: ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()
  const initialPathname = useRef(pathname)
  const sessionCheckPath = initialPathname.current === '/team' ? '/api/team-page' : '/api/auth/me'
  const [state, setState] = useState<AuthState>('checking')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    setState('checking')
    apiRequest(sessionCheckPath)
      .then(() => { if (active) setState('authenticated') })
      .catch((error: unknown) => {
        if (!active) return
        if (error instanceof ApiError && error.status === 401) {
          router.replace('/login')
          return
        }
        setState('unavailable')
      })
    return () => { active = false }
  }, [attempt, router, sessionCheckPath])

  if (state === 'authenticated') return children
  if (state === 'unavailable') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-canvas px-5 text-center text-ink">
        <div className="max-w-md">
          <h1 className="text-xl font-semibold">Could not verify your session</h1>
          <p className="mt-2 text-sm text-ink-muted">Check that the ArchiVault API is available, then try again.</p>
          <div className="mt-5 flex justify-center gap-3">
            <button type="button" className="btn-primary" onClick={() => setAttempt((value) => value + 1)}>Try again</button>
            <button type="button" className="btn-secondary" onClick={() => router.replace('/login')}>Return to sign in</button>
          </div>
        </div>
      </main>
    )
  }
  return (
    <main className="min-h-screen bg-canvas" role="status" aria-label="Checking your session">
      <span className="sr-only">Checking your session</span>
      <div aria-hidden="true" className="flex min-h-screen">
        <aside className="hidden w-[272px] flex-none flex-col gap-8 border-r border-line bg-surface p-6 lg:flex">
          <Logo />
          <div className="flex flex-col gap-3">{[0, 1, 2, 3, 4, 5, 6].map((item) => <div key={item} className="flex h-11 items-center gap-3 rounded-xl px-3"><Skeleton className="h-5 w-5 rounded" /><Skeleton className="h-3 w-28" /></div>)}</div>
          <div className="mt-auto flex items-center gap-3 border-t border-line-soft pt-5"><Skeleton className="h-10 w-10 rounded-full" /><span className="flex flex-col gap-2"><Skeleton className="h-3 w-28" /><Skeleton className="h-2.5 w-20" /></span></div>
        </aside>
        <div className="min-w-0 flex-1">
          <header className="flex h-[72px] items-center justify-between gap-6 border-b border-line-soft bg-surface px-5 sm:px-8"><Skeleton className="h-10 w-full max-w-sm rounded-full" /><div className="flex gap-3"><Skeleton className="h-9 w-9 rounded-full" /><Skeleton className="h-9 w-9 rounded-full" /></div></header>
          <div className="mx-auto flex w-full max-w-[1480px] flex-col gap-6 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
            <div className="flex items-center justify-between gap-4"><span className="flex flex-col gap-3"><Skeleton className="h-7 w-56" /><Skeleton className="h-3 w-80 max-w-full" /></span><Skeleton className="hidden h-11 w-36 rounded-full sm:block" /></div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((item) => <div key={item} className="card flex flex-col gap-4 p-5"><Skeleton className="h-9 w-9 rounded-xl" /><Skeleton className="h-3 w-28" /><Skeleton className="h-8 w-20" /><Skeleton className="h-3 w-4/5" /></div>)}</div>
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3"><div className="card flex flex-col gap-5 p-6 xl:col-span-2"><Skeleton className="h-4 w-48" /><Skeleton className="h-[260px] w-full rounded-2xl" /></div><div className="card flex flex-col gap-5 p-6"><Skeleton className="h-4 w-36" /><Skeleton className="mx-auto h-40 w-40 rounded-full" /><Skeleton className="h-3 w-full" /><Skeleton className="h-3 w-4/5" /></div></div>
          </div>
        </div>
      </div>
    </main>
  )
}
