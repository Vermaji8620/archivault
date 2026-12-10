'use client'

import { useRouter } from 'next/navigation'
import Login from '@/components/screens/Login'
import { apiRequest } from '@/lib/api'
import { prefetchOverviewData } from '@/lib/overview-prefetch'

interface LoginCredentials {
  email: string
  password: string
  remember: boolean
}

export default function LoginPage() {
  const router = useRouter()

  const signIn = async (credentials: LoginCredentials) => {
    const loadingStartedAt = Date.now()
    await apiRequest('/api/auth/login', { method: 'POST', body: JSON.stringify(credentials) })
    const overviewData = prefetchOverviewData()
    const minimumLoading = new Promise<void>((resolve) => {
      window.setTimeout(resolve, Math.max(0, 2000 - (Date.now() - loadingStartedAt)))
    })
    await Promise.all([overviewData, minimumLoading])
    router.replace('/overview')
    router.refresh()
  }

  return <Login onSignIn={signIn} />
}
