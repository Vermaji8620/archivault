'use client'

import { useSearchParams } from 'next/navigation'
import DocumentsView from '../screens/Documents'

export default function DocumentsRoute() {
  const params = useSearchParams()
  return <DocumentsView requestedDocumentId={params?.get('documentId') || undefined} />
}
