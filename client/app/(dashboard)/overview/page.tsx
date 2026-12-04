'use client'

import { useRouter } from 'next/navigation'
import Overview from '@/components/screens/Overview'

export default function OverviewPage() {
  const router = useRouter()
  return <Overview onAsk={(query) => router.push(`/search?q=${encodeURIComponent(query)}`)} />
}
