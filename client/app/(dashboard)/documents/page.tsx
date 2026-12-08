import { Suspense } from 'react'
import DocumentsRoute from '@/components/layout/DocumentsRoute'

export default function DocumentsPage() {
  return <Suspense fallback={<p className="text-sm text-ink-muted">Loading documents…</p>}><DocumentsRoute /></Suspense>
}
