'use client'

import { useRouter } from 'next/navigation'
import Login from '@/components/screens/Login'

export default function LoginPage() {
  const router = useRouter()
  return <Login onSignIn={() => router.replace('/overview')} />
}
