'use client'

import { useSearchParams } from 'next/navigation'
import SearchPageView from '@/components/screens/Search'

export default function SearchRoute() {
  const params = useSearchParams()
  const initialQuery = params?.get('q') || undefined
  return <SearchPageView key={initialQuery || 'empty'} initialQuery={initialQuery} />
}
