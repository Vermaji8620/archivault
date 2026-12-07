'use client'

import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { ApiError, apiRequest } from '@/lib/api'

type AuthState = 'checking' | 'authenticated' | 'unavailable'

export function AuthGate({ children }: { children: ReactNode }) {
  const router = useRouter()
  const [state, setState] = useState<AuthState>('checking')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    setState('checking')
    apiRequest('/api/auth/me')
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
  }, [attempt, router])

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
  return <main className="flex min-h-screen items-center justify-center bg-canvas text-sm text-ink-muted" role="status">Checking your session…</main>
}
