import { Suspense } from 'react'
import DocumentsRoute from '@/components/layout/DocumentsRoute'
import { Skeleton } from '@/components/ui'

function DocumentsLoading() {
  return (
    <div role="status" aria-label="Loading documents page" className="flex flex-col gap-6">
      <span className="sr-only">Loading documents page</span>
      <div className="flex items-center justify-between gap-4"><span className="flex flex-col gap-3"><Skeleton className="h-7 w-48" /><Skeleton className="h-3 w-72 max-w-full" /></span><Skeleton className="h-11 w-40 rounded-full" /></div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
        <div aria-hidden="true" className="card flex flex-col gap-4 p-4">{[0, 1, 2, 3, 4].map((item) => <Skeleton key={item} className="h-10 w-full rounded-xl" />)}</div>
        <div aria-hidden="true" className="card min-w-0 p-4 sm:p-5"><div className="flex flex-wrap gap-3"><Skeleton className="h-11 min-w-[220px] flex-[2_1_260px] rounded-full" /><Skeleton className="h-11 flex-[1_1_150px] rounded-full" /><Skeleton className="h-11 flex-[1_1_150px] rounded-full" /><Skeleton className="h-11 flex-[1_1_150px] rounded-full" /></div><Skeleton className="mt-5 h-3 w-40" /><div className="mt-4 overflow-hidden rounded-2xl border border-line-soft">{[0, 1, 2, 3, 4].map((item) => <div key={item} className="flex items-center gap-4 border-b border-line-soft p-4 last:border-0"><Skeleton className="h-10 w-10 flex-none rounded-xl" /><span className="flex flex-1 flex-col gap-2"><Skeleton className="h-3 w-3/5" /><Skeleton className="h-2.5 w-2/5" /></span><Skeleton className="h-3 w-12" /><Skeleton className="h-3 w-20" /><Skeleton className="h-6 w-24 rounded-full" /></div>)}</div></div>
      </div>
    </div>
  )
}

export default function DocumentsPage() {
  return <Suspense fallback={<DocumentsLoading />}><DocumentsRoute /></Suspense>
}
