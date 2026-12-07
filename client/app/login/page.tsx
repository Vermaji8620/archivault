'use client'

import { useRouter } from 'next/navigation'
import Login from '@/components/screens/Login'
import { apiRequest } from '@/lib/api'

interface LoginCredentials {
  email: string
  password: string
  remember: boolean
}

export default function LoginPage() {
  const router = useRouter()

  const signIn = async (credentials: LoginCredentials) => {
    await apiRequest('/api/auth/login', { method: 'POST', body: JSON.stringify(credentials) })
    router.replace('/overview')
    router.refresh()
  }

  return <Login onSignIn={signIn} />
}
