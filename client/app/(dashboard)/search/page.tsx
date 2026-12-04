import { Suspense } from 'react'
import SearchRoute from '@/components/layout/SearchRoute'

export default function SearchPage() {
  return <Suspense fallback={<p className="text-sm text-ink-muted">Loading search…</p>}><SearchRoute /></Suspense>
}
