import { Suspense } from 'react'
import SearchRoute from '@/components/layout/SearchRoute'
import { Skeleton } from '@/components/ui'

function SearchLoading() {
  return (
    <div role="status" aria-label="Loading search page" className="flex flex-col gap-6">
      <span className="sr-only">Loading search page</span>
      <div className="flex flex-col gap-3"><Skeleton className="h-7 w-60" /><Skeleton className="h-3 w-[min(36rem,100%)]" /></div>
      <div aria-hidden="true" className="card rounded-[28px] p-2"><Skeleton className="h-[52px] w-full rounded-full" /></div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3"><div aria-hidden="true" className="card p-6 lg:col-span-2"><Skeleton className="h-4 w-40" /><Skeleton className="mt-2 h-3 w-56" /><div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">{[0, 1, 2, 3].map((item) => <div key={item} className="flex min-h-[160px] flex-col gap-4 rounded-2xl border border-line p-4"><Skeleton className="h-8 w-8 rounded-lg" /><Skeleton className="h-3 w-full" /><Skeleton className="h-3 w-4/5" /><Skeleton className="mt-auto h-3 w-16" /></div>)}</div></div><div aria-hidden="true" className="card p-6"><Skeleton className="h-4 w-36" />{[0, 1, 2, 3].map((item) => <div key={item} className="mt-4 flex gap-3"><Skeleton className="h-4 w-4 flex-none rounded-full" /><span className="flex flex-1 flex-col gap-2"><Skeleton className="h-3 w-full" /><Skeleton className="h-2.5 w-3/5" /></span></div>)}</div></div>
    </div>
  )
}

export default function SearchPage() {
  return <Suspense fallback={<SearchLoading />}><SearchRoute /></Suspense>
}
